// Proves the install works by running the hooks the way each harness would.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DIR, STATE_FILE, git, loadConfig, readJson, readText, textHash } from './util.mjs';
import { HARNESS_FILES } from './install.mjs';
import { scan } from './scan.mjs';

const DANGER = 'git push --force origin main';
const payloads = {
  claude: (cwd) => ({ hook_event_name: 'PreToolUse', cwd, tool_name: 'Bash', tool_input: { command: DANGER } }),
  codex: (cwd) => ({ hook_event_name: 'PreToolUse', cwd, tool_name: 'Bash', tool_input: { command: DANGER } }),
  gemini: (cwd) => ({ hook_event_name: 'BeforeTool', cwd, tool_name: 'run_shell_command', tool_input: { command: DANGER } }),
  cursor: (cwd) => ({ hook_event_name: 'beforeShellExecution', cwd, command: DANGER, workspace_roots: [cwd] }),
  antigravity: (cwd) => ({ hookEventName: 'PreToolUse', cwd, workspacePaths: [cwd], toolCall: { name: 'run_command', args: { CommandLine: DANGER } } }),
};
const GUARD_EVENT = { claude: 'PreToolUse', codex: 'PreToolUse', gemini: 'BeforeTool', cursor: 'beforeShellExecution', antigravity: 'PreToolUse' };

export function guardEntry(root, h) {
  const json = readJson(path.join(root, HARNESS_FILES[h].file), null);
  const events = h === 'antigravity' ? json?.['companybraincrew'] : json?.hooks;
  if (events?.enabled === false) return null;
  return (events?.[GUARD_EVENT[h]] || []).flatMap((g) => g.hooks || [g]).find((x) => JSON.stringify(x).includes('brain.mjs')) || null;
}

/** Runs a configured hook with its real command line, as the harness does. */
export function runConfigured(root, h, entry, payload) {
  const opts = { cwd: h === 'antigravity' ? path.join(root, '.agents') : root, input: JSON.stringify(payload), encoding: 'utf8', windowsHide: true, timeout: 30000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, CLAUDE_PLUGIN_ROOT: '' } };
  return entry.args ? spawnSync(entry.command, entry.args.map((a) => a.replace('${CLAUDE_PROJECT_DIR}', root)), opts) : spawnSync(entry.command, { ...opts, shell: true });
}

export function doctor(root) {
  const results = [];
  const add = (level, text) => results.push({ level, text });
  const major = +process.versions.node.split('.')[0];
  add(major >= 18 ? 'ok' : 'fail', `Node ${process.versions.node}${major >= 18 ? '' : ' is too old; 18 or newer is needed'}`);
  const manifest = readJson(path.join(root, DIR, 'manifest.json'), null);
  if (!manifest) { add('fail', 'CompanyBrainCrew is not installed here. Run init first.'); return results; }

  if (git(root, ['rev-parse', '--git-dir']) === null) add('warn', 'Not a git repository, so there is no undo for agent edits. Run: git init');
  const edited = Object.entries(manifest.files).filter(([f]) => f !== `${DIR}/config.json`).filter(([f, h]) => { const t = readText(path.join(root, f)); return t === null || textHash(t) !== h; }).map(([f]) => f);
  const core = edited.filter((f) => f.startsWith(`${DIR}/`));
  if (core.length) add('fail', `Safety files changed or missing: ${core.join(', ')}. Run init --force to restore them.`); else add('ok', 'Safety files are intact');
  if (edited.length > core.length) add('info', `Skills edited or removed locally: ${edited.filter((f) => !core.includes(f)).join(', ')}`);

  let config;
  try { config = loadConfig(root); } catch (e) { add('fail', `${DIR}/config.json is not valid JSON: ${e.message}`); return results; }
  if (!config.checks.length) add('warn', `No test, lint or build command found, so "done" cannot be verified. Add one to the project, or set "checks" in ${DIR}/config.json.`);
  else add('ok', `Checks: ${config.checks.map((c) => c.name).join(', ')}`);
  for (const r of [...config.guard.allow, ...config.guard.ask, ...config.guard.deny]) { try { new RegExp(r); } catch { add('fail', `Guard rule is not a valid pattern: ${r}`); } }
  if (!config.guard.enabled) add('warn', 'The guard is turned off in config');

  for (const h of manifest.harnesses) {
    let entry = null; try { entry = guardEntry(root, h); } catch { /* reported below */ }
    if (!entry) { add('fail', `${h}: guard hook is missing from ${HARNESS_FILES[h].file}`); continue; }
    if (!config.guard.enabled) continue;
    const r = runConfigured(root, h, entry, payloads[h](root));
    if (/"(deny|ask|force_ask)"/.test(r.stdout || '')) add('ok', `${h}: guard stopped a test force-push (simulated, nothing was pushed)`);
    else add('fail', `${h}: guard did NOT stop a test force-push. ${(r.stderr || r.error?.message || '').trim().slice(0, 300)}`);
  }
  if (manifest.harnesses.includes('codex')) add('info', 'codex: hooks run only after you trust them. Open /hooks in Codex once, and again after each upgrade.');
  if (manifest.harnesses.includes('antigravity')) add('info', 'antigravity: hooks stay off until the workspace is trusted.');

  const agents = readText(path.join(root, 'AGENTS.md')) || '';
  if (!agents.includes('companybraincrew:start')) add('fail', 'AGENTS.md no longer has the CompanyBrainCrew section');
  const lines = agents.split('\n').length;
  if (lines > 200) add('warn', `AGENTS.md is ${lines} lines. Long instruction files get ignored; move detail into docs/.`);
  if (Buffer.byteLength(agents) > 32768) add('warn', 'AGENTS.md is over 32 KB, and Codex cuts it off there by default');
  const note = readText(path.join(root, STATE_FILE));
  if (note && Buffer.byteLength(note) > 6000) add('warn', `${STATE_FILE} is over 6,000 characters, so new sessions see only the start of it`);

  for (const f of ['.mcp.json', '.cursor/mcp.json', '.gemini/settings.json', '.agents/mcp_config.json', '.vscode/mcp.json']) {
    if (fs.existsSync(path.join(root, f))) for (const x of scan(path.join(root, f)).findings) add(x.severity === 'high' ? 'fail' : 'warn', `${f}: ${x.message}`);
  }
  return results;
}

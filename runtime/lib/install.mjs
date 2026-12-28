// Adds the harness to a project, and removes it. Never overwrites files or edits it does not own.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, DIR, STATE_FILE, VERSION, readJson, readText, textHash, writeFile } from './util.mjs';

const START = '<!-- companybraincrew:start -->';
const END = '<!-- companybraincrew:end -->';
const MANIFEST = `${DIR}/manifest.json`;

// Finds the runtime from any subfolder, using only quoting that sh, cmd.exe and PowerShell all accept.
const LAUNCH = `node -e "const p=require('path'),f=require('fs');let d=process.cwd(),b;for(;;){b=p.join(d,'${DIR}','brain.mjs');if(f.existsSync(b))break;const u=p.dirname(d);if(u===d){console.error('CompanyBrainCrew runtime not found');process.exit(1)}d=u}process.argv.splice(1,0,b);import(require('url').pathToFileURL(b).href)"`;
const launch = (harness, event) => `${LAUNCH} hook ${harness} ${event}`;
const isOurs = (entry) => { const s = JSON.stringify(entry); return s.includes(DIR) && s.includes('brain.mjs'); };

const claudeHook = (event, extra = {}) => ({ type: 'command', command: 'node', args: [`\${CLAUDE_PROJECT_DIR}/${DIR}/brain.mjs`, 'hook', 'claude', event], timeout: 30, ...extra });
const codexHook = (event) => ({ type: 'command', command: launch('codex', event), timeout: 30 });
const geminiHook = (event) => ({ type: 'command', name: `companybraincrew-${event}`, command: launch('gemini', event), timeout: 30000 });
const agHook = (event) => ({ type: 'command', command: launch('antigravity', event), timeout: 30 });

export const HARNESS_FILES = {
  claude: { file: '.claude/settings.json', hooks: {
    SessionStart: [{ hooks: [claudeHook('session-start')] }],
    PreToolUse: [{ matcher: 'Bash|PowerShell|Read|Write|Edit|MultiEdit|NotebookEdit|mcp__.*', hooks: [claudeHook('pre-tool', { onFailure: 'block' })] }],
    Stop: [{ hooks: [claudeHook('stop')] }] } },
  codex: { file: '.codex/hooks.json', hooks: {
    SessionStart: [{ hooks: [codexHook('session-start')] }],
    PreToolUse: [{ matcher: 'Bash|apply_patch|mcp__.*', hooks: [codexHook('pre-tool')] }],
    Stop: [{ hooks: [codexHook('stop')] }] } },
  gemini: { file: '.gemini/settings.json', hooks: {
    SessionStart: [{ hooks: [geminiHook('session-start')] }],
    BeforeTool: [{ matcher: 'run_shell_command|read_file|read_many_files|write_file|replace|mcp_.*', hooks: [geminiHook('pre-tool')] }],
    AfterAgent: [{ hooks: [geminiHook('stop')] }] } },
  cursor: { file: '.cursor/hooks.json', base: { version: 1 }, hooks: {
    sessionStart: [{ command: launch('cursor', 'session-start') }],
    beforeShellExecution: [{ command: launch('cursor', 'pre-tool'), failClosed: true }],
    beforeMCPExecution: [{ command: launch('cursor', 'pre-tool'), failClosed: true }],
    beforeReadFile: [{ command: launch('cursor', 'pre-tool'), failClosed: true }],
    stop: [{ command: launch('cursor', 'stop') }] } },
  antigravity: { file: '.agents/hooks.json', named: { 'companybraincrew': {
    SessionStart: [agHook('session-start')],
    PreToolUse: [{ matcher: 'run_command|read_file|write_file|edit_file|call_mcp_tool|mcp_.*', hooks: [agHook('pre-tool')] }],
    Stop: [agHook('stop')] } } },
};

export function detectHarnesses(root) {
  const has = (...p) => p.some((x) => fs.existsSync(path.join(root, x)));
  const found = [has('.claude', 'CLAUDE.md') && 'claude', has('.codex') && 'codex', has('.agents', '.agent') && 'antigravity',
    has('.cursor', '.cursorrules') && 'cursor', has('.gemini', 'GEMINI.md') && 'gemini'].filter(Boolean);
  return found.length ? found : ['claude', 'codex', 'antigravity'];
}

export function detectChecks(root) {
  const checks = [];
  const has = (f) => fs.existsSync(path.join(root, f));
  let pkg = null; try { pkg = readJson(path.join(root, 'package.json')); } catch { /* reported by the project's own tools */ }
  if (pkg?.scripts) {
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : has('bun.lock') || has('bun.lockb') ? 'bun' : 'npm';
    for (const names of [['lint'], ['typecheck', 'type-check', 'check-types', 'tsc'], ['test'], ['build']]) {
      const n = names.find((x) => pkg.scripts[x]);
      if (n && !/no test specified/.test(pkg.scripts[n])) checks.push({ name: names[0], command: `${pm} run ${n}` });
    }
  }
  if (has('pyproject.toml') || has('requirements.txt') || has('setup.py')) {
    const py = readText(path.join(root, 'pyproject.toml')) || '';
    const run = has('uv.lock') ? 'uv run ' : has('poetry.lock') ? 'poetry run ' : '';
    if (/\[tool\.ruff/.test(py)) checks.push({ name: 'ruff', command: `${run}ruff check .` });
    if (/\[tool\.mypy/.test(py)) checks.push({ name: 'mypy', command: `${run}mypy .` });
    if (has('tests') || has('test') || /pytest/.test(py)) checks.push({ name: 'pytest', command: `${run}pytest -q` });
  }
  if (has('go.mod')) checks.push({ name: 'go vet', command: 'go vet ./...' }, { name: 'go test', command: 'go test ./...' });
  if (has('Cargo.toml')) checks.push({ name: 'cargo test', command: 'cargo test' });
  if (has('composer.json') && (has('phpunit.xml') || has('phpunit.xml.dist'))) checks.push({ name: 'phpunit', command: 'php vendor/bin/phpunit' });
  if (has('pubspec.yaml')) checks.push({ name: 'flutter analyze', command: 'flutter analyze' }, { name: 'flutter test', command: 'flutter test' });
  if (has('mvnw')) checks.push({ name: 'maven', command: process.platform === 'win32' ? 'mvnw.cmd -q verify' : './mvnw -q verify' });
  if (has('gradlew')) checks.push({ name: 'gradle', command: process.platform === 'win32' ? 'gradlew.bat check' : './gradlew check' });
  return checks;
}

const stripOurs = (hooks) => {
  for (const [event, list] of Object.entries(hooks || {})) {
    if (!Array.isArray(list)) continue;
    const kept = list.map((g) => (Array.isArray(g.hooks) ? { ...g, hooks: g.hooks.filter((h) => !isOurs(h)) } : g))
      .filter((g) => (Array.isArray(g.hooks) ? g.hooks.length : !isOurs(g)));
    if (kept.length) hooks[event] = kept; else delete hooks[event];
  }
  return hooks;
};

const stripBlock = (text) => { const a = text.indexOf(START); const b = text.indexOf(END); return a < 0 || b < a ? text : `${text.slice(0, a).trimEnd()}\n${text.slice(b + END.length).replace(/^\s+/, '\n')}`.trimStart(); };
const withBlock = (text, block) => {
  const full = `${START}\n${block.trim()}\n${END}`;
  const a = text.indexOf(START); const b = text.indexOf(END);
  if (a >= 0 && b > a) return text.slice(0, a) + full + text.slice(b + END.length);
  return `${text.trimEnd()}${text.trim() ? '\n\n' : ''}${full}\n`;
};

const listFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listFiles(path.join(dir, e.name)) : [path.join(dir, e.name)]));

export function init(root, { source, harnesses, dryRun = false, force = false }) {
  const report = { harnesses, written: [], unchanged: [], kept: [], errors: [], checks: null };
  const old = readJson(path.join(root, MANIFEST), null) || { files: {}, created: [] };
  const files = {}; const created = new Set(old.created);
  const put = (rel, content) => {
    const cur = readText(path.join(root, rel));
    if (cur === content) { report.unchanged.push(rel); return; }
    if (cur === null) created.add(rel);
    report.written.push(rel);
    if (!dryRun) writeFile(path.join(root, rel), content);
  };
  /** Files we own outright: replaced on upgrade only if the user has not edited them. */
  const own = (rel, content) => {
    const cur = readText(path.join(root, rel));
    if (cur !== null && !force && textHash(cur) !== textHash(content) && textHash(cur) !== old.files[rel]) {
      report.kept.push(rel);
      if (old.files[rel]) files[rel] = old.files[rel];
      return;
    }
    files[rel] = textHash(content);
    if (cur !== null && textHash(cur) === textHash(content)) report.unchanged.push(rel); else put(rel, content);
  };

  // Read every config we will merge into first, so a broken one stops the install before anything is written.
  const configs = harnesses.map((h) => {
    const spec = HARNESS_FILES[h];
    try {
      const json = readJson(path.join(root, spec.file), null);
      if (json !== null && (typeof json !== 'object' || Array.isArray(json))) throw new Error('not a JSON object');
      return { h, spec, json: json || { ...spec.base } };
    } catch (e) { report.errors.push(`${spec.file} could not be read as JSON (${e.message}). Fix it, or add the hooks by hand, then run init again.`); return null; }
  });
  if (report.errors.length) return report;

  const runtime = path.join(source, 'runtime');
  for (const f of listFiles(runtime)) own(`${DIR}/${path.relative(runtime, f).replace(/\\/g, '/')}`, readText(f));
  const skills = path.join(source, 'skills');
  for (const f of listFiles(skills)) {
    const rel = path.relative(skills, f).replace(/\\/g, '/');
    own(`.agents/skills/${rel}`, readText(f));
    if (harnesses.includes('claude')) own(`.claude/skills/${rel}`, readText(f));
  }
  put(`${DIR}/.gitignore`, 'local/\n');
  files[`${DIR}/.gitignore`] = textHash('local/\n');

  const configFile = path.join(root, DIR, 'config.json');
  if (fs.existsSync(configFile)) report.checks = readJson(configFile, {}).checks || [];
  else {
    report.checks = detectChecks(root);
    const text = `${JSON.stringify({ ...DEFAULT_CONFIG, checks: report.checks }, null, 2)}\n`;
    files[`${DIR}/config.json`] = textHash(text);
    put(`${DIR}/config.json`, text);
  }
  if (old.files[`${DIR}/config.json`]) files[`${DIR}/config.json`] = old.files[`${DIR}/config.json`];

  if (!fs.existsSync(path.join(root, STATE_FILE))) put(STATE_FILE, readText(path.join(source, 'templates', 'STATE.md')));
  put('AGENTS.md', withBlock(readText(path.join(root, 'AGENTS.md')) || '', readText(path.join(source, 'templates', 'AGENTS.block.md'))));
  if (harnesses.includes('claude')) {
    const cur = readText(path.join(root, 'CLAUDE.md')) || '';
    if (!/^@(\.\/)?AGENTS\.md\s*$/m.test(stripBlock(cur))) put('CLAUDE.md', withBlock(cur, '@AGENTS.md'));
  }

  for (const { h, spec, json } of configs) {
    if (spec.named) Object.assign(json, spec.named);
    else {
      json.hooks = stripOurs(json.hooks || {});
      for (const [event, groups] of Object.entries(spec.hooks)) json.hooks[event] = [...(json.hooks[event] || []), ...groups];
    }
    if (h === 'gemini') { // Gemini CLI reads only GEMINI.md unless told otherwise
      const names = [json.context?.fileName ?? 'GEMINI.md'].flat();
      if (!names.includes('AGENTS.md')) json.context = { ...json.context, fileName: [...names, 'AGENTS.md'] };
    }
    put(spec.file, `${JSON.stringify(json, null, 2)}\n`);
  }

  for (const [rel, hash] of Object.entries(old.files)) { // files dropped by a newer version
    if (files[rel]) continue;
    if (!harnesses.includes('claude') && rel.startsWith('.claude/')) { files[rel] = hash; continue; }
    const cur = readText(path.join(root, rel));
    if (cur !== null && textHash(cur) === hash && !dryRun) fs.rmSync(path.join(root, rel));
  }
  const all = [...new Set([...(old.harnesses || []), ...harnesses])].sort();
  if (!dryRun) writeFile(path.join(root, MANIFEST), `${JSON.stringify({ version: VERSION, harnesses: all, files, created: [...created].sort() }, null, 2)}\n`);
  return report;
}

export function uninstall(root) {
  const manifest = readJson(path.join(root, MANIFEST), null);
  if (!manifest) throw new Error('CompanyBrainCrew is not installed here');
  const removed = []; const kept = [];
  const configs = Object.values(HARNESS_FILES).map((spec) => ({ spec, json: readJson(path.join(root, spec.file), null) })).filter((c) => c.json);
  for (const { spec, json } of configs) {
    const before = JSON.stringify(json);
    if (spec.named) for (const k of Object.keys(spec.named)) delete json[k];
    else if (json.hooks) { stripOurs(json.hooks); if (!Object.keys(json.hooks).length) delete json.hooks; }
    if (JSON.stringify(json) === before) continue;
    const rest = Object.keys(json).filter((k) => !(k in (spec.base || {})) && !(k === 'context' && spec.file.startsWith('.gemini')));
    if (!rest.length && manifest.created.includes(spec.file)) fs.rmSync(path.join(root, spec.file));
    else writeFile(path.join(root, spec.file), `${JSON.stringify(json, null, 2)}\n`);
    removed.push(`hooks in ${spec.file}`);
  }
  for (const f of ['AGENTS.md', 'CLAUDE.md']) {
    const cur = readText(path.join(root, f));
    if (!cur?.includes(START)) continue;
    const text = stripBlock(cur);
    if (!text.trim() && manifest.created.includes(f)) fs.rmSync(path.join(root, f)); else writeFile(path.join(root, f), text);
    removed.push(`our section in ${f}`);
  }
  const dirs = new Set();
  for (const [rel, hash] of Object.entries(manifest.files)) {
    const full = path.join(root, rel); const cur = readText(full);
    if (cur === null) continue;
    if (textHash(cur) !== hash) { kept.push(rel); continue; }
    fs.rmSync(full); removed.push(rel);
    for (let d = path.dirname(rel); d !== '.'; d = path.dirname(d)) dirs.add(d);
  }
  fs.rmSync(path.join(root, MANIFEST));
  fs.rmSync(path.join(root, DIR, 'local'), { recursive: true, force: true });
  for (const d of [...dirs].sort((a, b) => b.length - a.length)) { try { fs.rmdirSync(path.join(root, d)); } catch { /* not empty */ } }
  return { removed, kept };
}

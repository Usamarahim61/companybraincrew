// Payloads follow each vendor's published hook documentation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { approve } from '../runtime/lib/guard.mjs';
import { runConfigured } from '../runtime/lib/doctor.mjs';
import { HARNESS_FILES } from '../runtime/lib/install.mjs';
import { BRAIN, SOURCE, cli, project, write } from './helpers.mjs';

const setup = (t) => { const root = project(t, { 'a.js': '1', 'package.json': { scripts: { test: 'node a.js' } } }); cli(SOURCE, BRAIN, 'init', root, '--harness', 'all'); return root; };
const entry = (h, ev) => { const e = HARNESS_FILES[h].named?.['companybraincrew'] || HARNESS_FILES[h].hooks; const g = e[ev][0]; return g.hooks?.[0] || g; };
const fire = (root, h, ev, p) => { const r = runConfigured(root, h, entry(h, ev), p); assert.equal(r.status, 0, r.stderr); return r.stdout ? JSON.parse(r.stdout) : null; };

const H = {
  claude: { pre: 'PreToolUse', start: 'SessionStart', stop: 'Stop', shell: (c) => ({ tool_name: 'Bash', tool_input: { command: c } }), id: { session_id: 's' }, ask: (o) => o.hookSpecificOutput.permissionDecision === 'ask', none: (o) => o === null, blocks: (o) => o?.decision === 'block', again: { stop_hook_active: true } },
  codex: { pre: 'PreToolUse', start: 'SessionStart', stop: 'Stop', shell: (c) => ({ tool_name: 'Bash', tool_input: { command: c } }), id: { session_id: 's' }, ask: (o) => o.hookSpecificOutput.permissionDecision === 'deny', none: (o) => o === null, blocks: (o) => o?.decision === 'block', again: { stop_hook_active: true } },
  gemini: { pre: 'BeforeTool', start: 'SessionStart', stop: 'AfterAgent', shell: (c) => ({ tool_name: 'run_shell_command', tool_input: { command: c } }), id: { session_id: 's' }, ask: (o) => o.decision === 'deny', none: (o) => Object.keys(o).length === 0, blocks: (o) => o.decision === 'deny', again: { stop_hook_active: true } },
  antigravity: { pre: 'PreToolUse', start: 'SessionStart', stop: 'Stop', shell: (c) => ({ toolCall: { name: 'run_command', args: { CommandLine: c } } }), id: { conversationId: 's' }, ask: (o) => o.decision === 'force_ask', none: (o) => Object.keys(o).length === 0, blocks: (o) => o.decision === 'continue', again: { continuationActive: true } },
  cursor: { pre: 'beforeShellExecution', start: 'sessionStart', stop: 'stop', shell: (c) => ({ command: c, hook_event_name: 'beforeShellExecution' }), id: { conversation_id: 's' }, ask: (o) => o.permission === 'ask', none: (o) => o.permission === 'allow' || Object.keys(o).length === 0, blocks: (o) => !!o.followup_message, again: { status: 'aborted' } },
};
for (const [h, x] of Object.entries(H)) {
  test(`${h}: guard, memory and done gate`, (t) => {
    const root = setup(t); const p = (o) => ({ cwd: root, ...x.id, ...o });
    assert.ok(x.ask(fire(root, h, x.pre, p(x.shell('git push --force')))));
    assert.ok(x.none(fire(root, h, x.pre, p(x.shell('git status')))));
    write(root, 'docs/state/STATE.md', '# Handoff\n- Next step: ship the blue button');
    assert.match(JSON.stringify(fire(root, h, x.start, p({}))), /blue button/);
    assert.ok(x.none(fire(root, h, x.stop, p({}))), 'nothing changed, so no reminder');
    write(root, 'a.js', '2');
    assert.ok(x.none(fire(root, h, x.stop, p(x.again))), 'never loops');
    assert.ok(x.blocks(fire(root, h, x.stop, p({}))), 'changed and unverified');
    assert.ok(x.none(fire(root, h, x.stop, p({}))), 'reminds once');
    write(root, 'a.js', '3');
    assert.equal(cli(root, '.companybraincrew/brain.mjs', 'verify').status, 0);
    assert.ok(x.none(fire(root, h, x.stop, p({}))), 'verified');
  });
}
test('a deny-only harness gets a single-use approval code; the agent cannot use it', (t) => {
  const root = setup(t); const p = { cwd: root, ...H.codex.shell('git reset --hard') };
  const reason = fire(root, 'codex', 'PreToolUse', p).hookSpecificOutput.permissionDecisionReason;
  const code = /allow ([0-9a-f]{10})/.exec(reason)[1];
  const r = cli(root, '.companybraincrew/brain.mjs', 'allow', code);
  assert.equal(r.status, 1); assert.match(r.stderr, /person runs it/);
  assert.ok(approve(root, code));
  assert.equal(fire(root, 'codex', 'PreToolUse', p), null);
  assert.ok(fire(root, 'codex', 'PreToolUse', p), 'works once only');
});
test('unreadable input blocks the action instead of letting it through', (t) => {
  const root = setup(t);
  for (const h of Object.keys(H)) {
    const r = spawnSync(process.execPath, ['.companybraincrew/brain.mjs', 'hook', h, 'pre-tool'], { cwd: root, input: 'not json', encoding: 'utf8' });
    assert.equal(r.status, 0); assert.match(r.stdout, /"deny"/);
  }
});
test('other tool shapes', (t) => {
  const root = setup(t);
  assert.ok(fire(root, 'codex', 'PreToolUse', { cwd: root, tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Update File: .companybraincrew/config.json\n' } }));
  assert.equal(fire(root, 'codex', 'PreToolUse', { cwd: root, tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Update File: a.js\n' } }), null);
  assert.equal(fire(root, 'cursor', 'beforeReadFile', { hook_event_name: 'beforeReadFile', file_path: '/x/.env', workspace_roots: [root] }).permission, 'deny');
  assert.equal(fire(root, 'cursor', 'beforeMCPExecution', { tool_name: 'query', tool_input: '{"sql":"DROP TABLE x"}', command: 'npx x', workspace_roots: [root] }).permission, 'ask');
  assert.equal(fire(root, 'antigravity', 'PreToolUse', { cwd: root, toolCall: { name: 'call_mcp_tool', args: { ServerName: 'pg', ToolName: 'query', Arguments: { sql: 'DROP TABLE x' } } } }).decision, 'force_ask');
  assert.equal(fire(root, 'claude', 'PreToolUse', { cwd: root, tool_name: 'Read', tool_input: { file_path: `${root}/.env` } }).hookSpecificOutput.permissionDecision, 'ask');
});
test('Claude plugin guards a project with no install, and steps aside when there is one', (t) => {
  const hook = JSON.parse(readFileSync(`${SOURCE}/hooks/hooks.json`, 'utf8')).hooks.PreToolUse[0].hooks[0];
  const go = (root) => spawnSync(hook.command, hook.args.map((a) => a.replace('${CLAUDE_PLUGIN_ROOT}', SOURCE)), { cwd: root, encoding: 'utf8', input: JSON.stringify({ cwd: root, tool_name: 'Bash', tool_input: { command: 'git push -f' } }), env: { ...process.env, CLAUDE_PLUGIN_ROOT: SOURCE, CLAUDE_PROJECT_DIR: root } });
  assert.match(go(project(t, {})).stdout, /"ask"/);
  assert.equal(go(setup(t)).stdout, '');
});

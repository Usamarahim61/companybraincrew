import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { BRAIN, SOURCE, cli, exists, project, read, write } from './helpers.mjs';
import { loadConfig } from '../runtime/lib/util.mjs';

const tree = (root, d = '') => fs.readdirSync(path.join(root, d), { withFileTypes: true }).filter((e) => e.name !== '.git')
  .flatMap((e) => (e.isDirectory() ? tree(root, path.posix.join(d, e.name)) : [[path.posix.join(d, e.name), read(root, path.posix.join(d, e.name))]]));

test('install keeps user content, repeats cleanly, and uninstall restores the project', (t) => {
  const root = project(t, {
    'AGENTS.md': '# Mine\n\nKeep me.\n', 'CLAUDE.md': '# Claude notes\n',
    '.claude/settings.json': '{\n  "model": "opus",\n  "hooks": {\n    "Stop": [\n      {\n        "hooks": [\n          {\n            "type": "command",\n            "command": "mine.sh"\n          }\n        ]\n      }\n    ]\n  }\n}\n',
    '.agents/skills/plan-feature/SKILL.md': 'my own skill', 'package.json': { scripts: { test: 'node -e 0', lint: 'node -e 0' } },
  });
  const before = tree(root);
  let r = cli(SOURCE, BRAIN, 'init', root, '--harness', 'all');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Kept your version of: .agents\/skills\/plan-feature/);
  const settings = JSON.parse(read(root, '.claude/settings.json'));
  assert.equal(settings.model, 'opus');
  assert.equal(settings.hooks.Stop.length, 2);
  assert.match(read(root, 'AGENTS.md'), /Keep me\.[\s\S]*brain\.mjs verify/);
  assert.match(read(root, 'CLAUDE.md'), /# Claude notes[\s\S]*^@AGENTS\.md$/m);
  assert.deepEqual(JSON.parse(read(root, '.gemini/settings.json')).context.fileName, ['GEMINI.md', 'AGENTS.md']);
  assert.deepEqual(JSON.parse(read(root, '.companybraincrew/config.json')).checks.map((c) => c.command), ['npm run lint', 'npm run test']);
  const once = tree(root);
  r = cli(SOURCE, BRAIN, 'init', root, '--harness', 'all');
  assert.deepEqual(tree(root), once, 'second install changes nothing');
  r = cli(root, '.companybraincrew/brain.mjs', 'uninstall');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(tree(root).filter(([f]) => f !== 'docs/state/STATE.md').map(([f, c]) => [f, c.trim()]), before.map(([f, c]) => [f, c.trim()]));
});
test('broken config stops the install before anything is written', (t) => {
  const root = project(t, { '.claude/settings.json': '{ // comment\n}' });
  const r = cli(SOURCE, BRAIN, 'init', root);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Nothing was changed/);
  assert.ok(!exists(root, '.companybraincrew') && !exists(root, 'AGENTS.md'));
});
test('dry run writes nothing', (t) => {
  const root = project(t, { 'a.txt': 'a' });
  assert.equal(cli(SOURCE, BRAIN, 'init', root, '--dry-run').status, 0);
  assert.deepEqual(tree(root).map(([f]) => f), ['a.txt']);
});
test('an upgrade replaces untouched files and keeps edited ones', (t) => {
  const root = project(t, {});
  cli(SOURCE, BRAIN, 'init', root, '--harness=codex');
  write(root, '.agents/skills/plan-feature/SKILL.md', 'edited');
  cli(SOURCE, BRAIN, 'init', root, '--harness=codex');
  assert.equal(read(root, '.agents/skills/plan-feature/SKILL.md'), 'edited');
  cli(SOURCE, BRAIN, 'init', root, '--harness=codex', '--force');
  assert.match(read(root, '.agents/skills/plan-feature/SKILL.md'), /name: plan-feature/);
  assert.ok(!exists(root, '.claude'));
});
test('doctor runs every harness hook for real and notices damage', (t) => {
  const root = project(t, { 'package.json': { scripts: { test: 'node -e 0' } } });
  cli(SOURCE, BRAIN, 'init', root, '--harness', 'all');
  let r = cli(root, '.companybraincrew/brain.mjs', 'doctor');
  assert.equal(r.status, 0, r.stdout);
  for (const h of ['claude', 'codex', 'gemini', 'cursor', 'antigravity']) assert.match(r.stdout, new RegExp(`OK +${h}: guard stopped`));
  fs.appendFileSync(path.join(root, '.companybraincrew/lib/guard.mjs'), '\nsyntax error');
  fs.rmSync(path.join(root, '.codex/hooks.json'));
  r = cli(root, '.companybraincrew/brain.mjs', 'doctor');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Safety files changed/); assert.match(r.stdout, /codex: guard hook is missing/);
});
test('a project that was empty at install is gated once it has a test command', (t) => {
  const root = project(t, {});
  const env = { ...process.env, CLAUDE_PROJECT_DIR: root }; delete env.CLAUDE_PLUGIN_ROOT;
  const hook = (event) => spawnSync(process.execPath, ['.companybraincrew/brain.mjs', 'hook', 'claude', event], { cwd: root, encoding: 'utf8', env, input: JSON.stringify({ session_id: 's', cwd: root }) }).stdout;
  assert.equal(cli(SOURCE, BRAIN, 'init', root, '--harness', 'claude').status, 0);
  hook('session-start');
  write(root, 'a.js', '1');
  assert.equal(hook('stop').trim(), '', 'nothing to run yet, so nothing is asked');
  assert.equal(cli(root, '.companybraincrew/brain.mjs', 'verify').status, 2);
  write(root, 'package.json', { scripts: { test: 'node -e 0' } });
  assert.match(hook('stop'), /"block"/);
  assert.equal(cli(root, '.companybraincrew/brain.mjs', 'verify').status, 0);
  assert.equal(hook('stop').trim(), '');
});
test('configured checks are used instead of detected ones', (t) => {
  const root = project(t, { 'package.json': { scripts: { test: 'node -e 1' } }, '.companybraincrew/config.json': { checks: [{ name: 'mine', command: 'node -e 0' }] } });
  assert.deepEqual(loadConfig(root).checks.map((c) => c.name), ['mine']);
});

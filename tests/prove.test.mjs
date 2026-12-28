import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BRAIN, cli, commit, exists, project, read, sh, write } from './helpers.mjs';

const T = "const assert = require('assert'); require('dep'); assert.equal(require('../src/add.js')(2, 2), 4);\n";
const files = { '.gitignore': 'node_modules/\n', 'src/add.js': 'module.exports = (a, b) => a - b;\n', 'node_modules/dep/index.js': 'module.exports = 1;\n' };
const prove = (root, ...a) => cli(root, BRAIN, 'prove', 'tests/add.test.js', ...a, '--', 'node', 'tests/add.test.js');
const leftovers = () => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('cbc-prove-')).length;

test('a test that fails on the old code and passes on the new is proven, and the project is untouched', (t) => {
  const root = project(t, files);
  write(root, 'src/add.js', 'module.exports = (a, b) => a + b;\n');
  write(root, 'tests/add.test.js', T);
  const status = sh(root, 'status', '--porcelain').stdout; const before = leftovers();
  const r = prove(root);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /AssertionError[\s\S]*PROVEN/);
  assert.equal(sh(root, 'status', '--porcelain').stdout, status);
  assert.equal(read(root, 'node_modules/dep/index.js'), files['node_modules/dep/index.js'], 'linked dependencies survive the cleanup');
  assert.equal(leftovers(), before, 'the temporary copy is removed');
  commit(root);
  assert.equal(prove(root).status, 1, 'already committed, so HEAD has the fix');
  assert.equal(prove(root, '--base', 'HEAD~1').status, 0);
});
test('a test that proves nothing is reported', (t) => {
  const root = project(t, files);
  write(root, 'tests/add.test.js', "require('assert').ok(true);\n");
  let r = prove(root);
  assert.equal(r.status, 1); assert.match(r.stdout, /NOT PROVEN: the test also passes on the old code/);
  write(root, 'tests/add.test.js', T);
  r = prove(root);
  assert.equal(r.status, 1); assert.match(r.stdout, /NOT PROVEN: the test fails on the current code/);
});
test('prove works in a subfolder project and refuses unsafe or missing input', (t) => {
  const root = project(t, { 'app/.companybraincrew/brain.mjs': '', 'app/src/add.js': files['src/add.js'], 'app/node_modules/dep/index.js': '' });
  const app = path.join(root, 'app');
  write(app, 'src/add.js', 'module.exports = (a, b) => a + b;\n'); write(app, 'tests/add.test.js', T);
  assert.equal(prove(app).status, 0);
  write(root, 'outside.js', '');
  assert.match(cli(app, BRAIN, 'prove', '../outside.js', '--', 'node', '-v').stderr, /Not a file in this project/);
  assert.match(cli(app, BRAIN, 'prove', 'nope.js', '--', 'node', '-v').stderr, /not found/);
  assert.match(prove(app, '--base', 'nope').stderr, /No such commit/);
  assert.ok(exists(app, 'node_modules/dep/index.js'));
});
test('an unfinished plan is shown at the start of a session, and a finished one is not', (t) => {
  const root = project(t, { '.companybraincrew/brain.mjs': '', 'docs/state/PLAN.md': '- [x] 1. Store\n- [ ] 2. Overdue rule\n- [ ] 3. CSV\n' });
  assert.match(cli(root, BRAIN, 'status').stdout, /1 of 3 tasks done\. Next task: 2\. Overdue rule/);
  write(root, 'docs/state/PLAN.md', '- [x] 1. Store\n');
  assert.doesNotMatch(cli(root, BRAIN, 'status').stdout, /Unfinished plan/);
});

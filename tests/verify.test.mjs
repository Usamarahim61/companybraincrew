import test from 'node:test';
import assert from 'node:assert/strict';
import { verify, verificationStatus } from '../runtime/lib/verify.mjs';
import { commit, project, write } from './helpers.mjs';

const cfg = (checks) => ({ checks });
const ok = { name: 'ok', command: 'node ok.js' };
const base = { 'ok.js': '', 'a.js': '1', '.gitignore': '.companybraincrew/local/\n' };

for (const git of [true, false]) {
  test(`a pass goes stale when code changes (git: ${git})`, async (t) => {
    const root = project(t, { ...base, '.companybraincrew/config.json': cfg([ok]) }, { git });
    assert.equal(verificationStatus(root).status, 'none');
    assert.equal((await verify(root)).status, 'pass');
    write(root, 'README.md', 'docs do not matter');
    assert.equal(verificationStatus(root).status, 'pass');
    write(root, 'a.js', '2');
    assert.equal(verificationStatus(root).status, 'stale');
    write(root, 'a.js', '1');
    assert.equal(verificationStatus(root).status, 'pass');
    write(root, 'my new.js', 'x');
    assert.equal(verificationStatus(root).status, 'stale');
  });
}
test('committing verified files keeps the pass', async (t) => {
  const root = project(t, { ...base, '.companybraincrew/config.json': cfg([ok]) });
  write(root, 'a.js', 'changed\n'); write(root, 'new.js', 'new\n');
  await verify(root); commit(root);
  assert.equal(verificationStatus(root).status, 'pass');
});
test('failures, timeouts and missing checks are never a pass', async (t) => {
  const root = project(t, { ...base, 'bad.js': 'console.log("why"); process.exit(3)', 'slow.js': 'setTimeout(()=>{}, 60000)', '.companybraincrew/config.json': cfg([ok, { name: 'bad', command: 'node bad.js' }, { name: 'slow', command: 'node slow.js', timeoutSec: 1 }]) });
  const r = await verify(root);
  assert.equal(r.status, 'fail');
  assert.deepEqual(r.checks.map((c) => c.exitCode), [0, 3, 124]);
  assert.match(r.checks[1].tail, /why/);
  write(root, '.companybraincrew/config.json', cfg([]));
  assert.equal((await verify(root)).status, 'unconfigured');
});
test('files changed during the run do not count as verified', async (t) => {
  const root = project(t, { ...base, 'ok.js': 'require("fs").writeFileSync("gen.js", "x")', '.companybraincrew/config.json': cfg([ok]) });
  const r = await verify(root);
  assert.equal(r.status, 'unstable');
  assert.deepEqual(r.changedDuringRun, ['gen.js']);
  assert.equal((await verify(root)).status, 'pass');
});
test('weakened tests are reported', async (t) => {
  const root = project(t, { ...base, 'tests/a.test.js': 'it("a", f)\n', 'tests/b.test.js': 'x\n', 'package.json': '{\n"scripts": {\n"test": "jest"\n}}\n', '.companybraincrew/config.json': cfg([ok]) });
  write(root, 'tests/a.test.js', 'it.skip("a", f)\n');
  write(root, 'package.json', '{\n"scripts": {\n"test": "jest || true"\n}}\n');
  (await import('node:fs')).rmSync(`${root}/tests/b.test.js`);
  const w = (await verify(root)).warnings.join('\n');
  assert.match(w, /skipped/); assert.match(w, /deleted: tests\/b/); assert.match(w, /forced to pass/);
});

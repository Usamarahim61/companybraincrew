// Proves that a test catches the problem: it must fail on the old code and pass on the new code.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runCheck } from './verify.mjs';
import { git, loadConfig } from './util.mjs';

const DEPENDENCIES = ['node_modules', '.venv', 'venv', 'vendor'];

/** Checks out a commit into a new temporary folder without touching the project, its index or its branches. */
function oldCopy(root, base) {
  const top = git(root, ['rev-parse', '--show-toplevel'])?.trim();
  if (!top) throw new Error('prove needs a git repository');
  if (git(root, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]) === null) throw new Error(`No such commit: ${base}`);
  const prefix = git(root, ['rev-parse', '--show-prefix']).trim();
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cbc-prove-')));
  const tree = path.join(tmp, 'tree');
  const env = { ...process.env, GIT_INDEX_FILE: path.join(tmp, 'index') };
  fs.mkdirSync(tree);
  for (const args of [['read-tree', base], ['checkout-index', '-a', `--prefix=${tree.replace(/\\/g, '/')}/`]]) {
    const r = spawnSync('git', args, { cwd: top, env, encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error(`git ${args[0]} failed: ${(r.stderr || '').trim()}`); }
  }
  const copy = path.join(tree, prefix);
  fs.mkdirSync(copy, { recursive: true });
  return { tmp, copy };
}

export async function prove(root, { files, command, base = 'HEAD' }) {
  if (!files.length) throw new Error('Give the test file, for example: prove tests/date.test.js -- node --test tests/date.test.js');
  const run = command || loadConfig(root).checks.find((c) => /test/i.test(c.name))?.command;
  if (!run) throw new Error('No test command found. Add it after --, for example: prove tests/a.test.js -- npm test');
  const rels = files.map((f) => {
    const rel = path.relative(root, path.resolve(f));
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Not a file in this project: ${f}`);
    if (!fs.statSync(path.join(root, rel), { throwIfNoEntry: false })?.isFile()) throw new Error(`Test file not found: ${f}`);
    return rel;
  });

  const now = await runCheck(root, { name: 'new code', command: run });
  if (!now.pass) return { status: 'fails-now', command: run, tail: now.tail };

  const { tmp, copy } = oldCopy(root, base);
  const links = [];
  try {
    for (const d of DEPENDENCIES) {
      const from = path.join(root, d); const to = path.join(copy, d);
      if (!fs.existsSync(from) || fs.existsSync(to)) continue;
      fs.symlinkSync(from, to, 'junction');
      links.push(to);
    }
    for (const rel of rels) { fs.mkdirSync(path.dirname(path.join(copy, rel)), { recursive: true }); fs.copyFileSync(path.join(root, rel), path.join(copy, rel)); }
    const old = await runCheck(copy, { name: 'old code', command: run });
    const status = old.exitCode === 124 ? 'timeout' : old.pass ? 'passes-before' : 'proven';
    return { status, command: run, tail: old.tail };
  } finally {
    // Remove the links themselves first, so deleting the copy can never reach the real dependencies.
    for (const l of links) fs.unlinkSync(l);
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
}

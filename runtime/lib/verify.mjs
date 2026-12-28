// Runs the project's real checks and stores a receipt tied to the exact file contents that were checked.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { git, globToRegex, loadConfig, localPath, readJson, sha, writeJson } from './util.mjs';

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', '.next', 'coverage', 'target', '__pycache__', '.venv', 'venv']);

/** Map of path -> content id. With git, committing or staging does not change the result. */
export function snapshot(root, ignore) {
  const skip = ignore.map(globToRegex);
  const files = new Map();
  const add = (p, id) => { if (!skip.some((r) => r.test(p))) files.set(p, id); };
  const index = git(root, ['ls-files', '-s', '-z']);
  if (index !== null) {
    for (const e of index.split('\0')) { const m = /^\d+ ([0-9a-f]+) \d\t([\s\S]+)$/.exec(e); if (m) add(m[2], m[1]); }
    const changed = new Set((git(root, ['ls-files', '-m', '-o', '--exclude-standard', '-z']) || '').split('\0').filter(Boolean));
    const present = [];
    for (const p of changed) {
      const st = fs.statSync(path.join(root, p), { throwIfNoEntry: false });
      if (!st) files.delete(p);
      else if (st.isFile() && !skip.some((r) => r.test(p))) present.push(p);
    }
    if (present.length) {
      const ids = (git(root, ['hash-object', '--stdin-paths'], present.join('\n') + '\n') || '').trim().split('\n');
      if (ids.length !== present.length) throw new Error('git could not hash the working tree');
      present.forEach((p, i) => add(p, ids[i]));
    }
  } else {
    (function walk(dir) {
      for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const p = dir ? `${dir}/${e.name}` : e.name;
        if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); } else if (e.isFile()) {
          const full = path.join(root, p); const st = fs.statSync(full);
          add(p, st.size > 5e6 ? `${st.size}:${st.mtimeMs}` : sha(fs.readFileSync(full)));
        }
      }
    })('');
  }
  return files;
}
export const fingerprint = (snap) => sha([...snap].map(([p, id]) => `${p}\0${id}`).sort().join('\n'));
export const diffSnapshots = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((p) => a.get(p) !== b.get(p)).sort();

const receiptFile = (root) => localPath(root, 'receipt.json');
export const readReceipt = (root) => { try { return readJson(receiptFile(root)); } catch { return null; } };

export function runCheck(root, check) {
  return new Promise((resolve) => {
    const started = Date.now();
    const posix = process.platform !== 'win32';
    const child = spawn(check.command, { cwd: path.resolve(root, check.cwd || '.'), shell: true, detached: posix, windowsHide: true,
      env: { ...process.env, CI: process.env.CI || '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; let timedOut = false; let done = false;
    const take = (d) => { output = (output + d).slice(-200000); };
    child.stdout.on('data', take); child.stderr.on('data', take);
    const timer = setTimeout(() => {
      timedOut = true;
      if (posix) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } }
      else spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true });
    }, (check.timeoutSec || 600) * 1000);
    const finish = (code, err) => {
      if (done) return; done = true; clearTimeout(timer);
      const exitCode = timedOut ? 124 : code ?? 1;
      resolve({ name: check.name, command: check.command, exitCode, pass: exitCode === 0, ms: Date.now() - started,
        tail: (err ? String(err) : output).trimEnd().split('\n').slice(-40).join('\n') + (timedOut ? '\n[timed out]' : '') });
    };
    child.on('error', (e) => finish(1, e));
    child.on('close', (code) => finish(code));
  });
}

/** Signs that tests were switched off rather than fixed, in uncommitted changes. */
export function testIntegrity(root) {
  const warnings = [];
  const isTest = (p) => /(^|\/)(tests?|__tests__|spec)\/|[._-](test|spec)\.|(^|\/)test_[^/]+\.py$|_test\.(go|py|rb)$/i.test(p);
  const names = git(root, ['diff', 'HEAD', '--name-status', '--no-renames', '-z', '--relative']);
  if (!names) return warnings;
  const parts = names.split('\0');
  for (let i = 0; i + 1 < parts.length; i += 2) if (parts[i] === 'D' && isTest(parts[i + 1])) warnings.push(`test file deleted: ${parts[i + 1]}`);
  let file = '';
  for (const line of (git(root, ['diff', 'HEAD', '--unified=0', '--no-color', '--no-ext-diff', '--relative']) || '').split('\n')) {
    if (line.startsWith('+++ ')) file = line.replace(/^\+\+\+ (b\/)?/, '').trim();
    else if (line.startsWith('+') && isTest(file)
      && /\b(it|test|describe|context)\.(skip|only|todo)\b|\bx(it|describe|test)\s*\(|@(pytest\.mark\.(skip|xfail)|unittest\.skip|Disabled|Ignore)\b|\bpytest\.skip\(|\bt\.Skip\(|#\[ignore\]/.test(line)) warnings.push(`test skipped or narrowed in ${file}: ${line.slice(1).trim().slice(0, 100)}`);
    else if (line.startsWith('+') && /package\.json$/.test(file) && /"(test|lint|typecheck|build)[^"]*"\s*:.*(\|\| *true|exit 0)/.test(line)) warnings.push(`check forced to pass in ${file}: ${line.slice(1).trim().slice(0, 100)}`);
  }
  return warnings;
}

export async function verify(root, log = () => {}) {
  const config = loadConfig(root);
  if (!config.checks.length) return { status: 'unconfigured' };
  const before = snapshot(root, config.verify.ignore);
  const checks = [];
  for (const c of config.checks) {
    log(`running ${c.name}: ${c.command}`);
    const r = await runCheck(root, c);
    log(`${r.pass ? 'PASS' : 'FAIL'} ${c.name} (exit ${r.exitCode}, ${(r.ms / 1000).toFixed(1)}s)`);
    if (!r.pass) log(r.tail);
    checks.push(r);
  }
  const after = snapshot(root, config.verify.ignore);
  const changedDuringRun = diffSnapshots(before, after);
  const receipt = { at: new Date().toISOString(), fingerprint: fingerprint(after), changedDuringRun,
    status: checks.every((c) => c.pass) ? (changedDuringRun.length ? 'unstable' : 'pass') : 'fail', checks, warnings: testIntegrity(root) };
  writeJson(receiptFile(root), receipt);
  return receipt;
}

/** pass | fail | unstable | stale | none | unconfigured, for the files as they are now. */
export function verificationStatus(root, config = loadConfig(root)) {
  if (!config.checks.length) return { status: 'unconfigured' };
  const receipt = readReceipt(root);
  const fp = fingerprint(snapshot(root, config.verify.ignore));
  if (!receipt) return { status: 'none', fingerprint: fp };
  return { status: receipt.fingerprint === fp ? receipt.status : 'stale', fingerprint: fp, receipt };
}

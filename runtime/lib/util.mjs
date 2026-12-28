import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const VERSION = '1.1.0';
export const DIR = '.companybraincrew';
export const STATE_FILE = 'docs/state/STATE.md';
export const PLAN_FILE = 'docs/state/PLAN.md';

export const DEFAULT_CONFIG = {
  checks: [],
  verify: { ignore: ['docs/state/**', '.companybraincrew/**', '**/*.md'], gate: true },
  guard: { enabled: true, allow: [], ask: [], deny: [] },
};

export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
// Git may rewrite line endings on checkout, so hashes ignore CRLF differences.
export const textHash = (s) => sha(String(s).replace(/\r\n/g, '\n'));

export function readText(file) {
  try { return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    throw e;
  }
}

export function readJson(file, fallback = null) {
  const text = readText(file);
  if (text === null || text.trim() === '') return fallback;
  return JSON.parse(text);
}

export function writeFile(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}
export const writeJson = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');

/** Nearest ancestor with an install, else nearest git root, else the start directory. */
export function findRoot(start = process.cwd()) {
  const from = path.resolve(start);
  for (const marker of [path.join(DIR, 'brain.mjs'), '.git']) {
    for (let d = from; ; d = path.dirname(d)) {
      if (fs.existsSync(path.join(d, marker))) return d;
      if (path.dirname(d) === d) break;
    }
  }
  return from;
}

/** The project's own test, lint and build commands. */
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

export function loadConfig(root) {
  const c = readJson(path.join(root, DIR, 'config.json'), {}) || {};
  let checks = Array.isArray(c.checks) ? c.checks : [];
  // A new project often has no commands at install time, so keep looking until some are configured.
  if (!checks.length) { try { checks = detectChecks(root); } catch { /* must not break the guard */ } }
  return {
    checks,
    verify: { ...DEFAULT_CONFIG.verify, ...c.verify },
    guard: { ...DEFAULT_CONFIG.guard, ...c.guard },
  };
}

export const localPath = (root, ...p) => path.join(root, DIR, 'local', ...p);
export const isInstalled = (root) => fs.existsSync(path.join(root, DIR, 'brain.mjs'));

export function git(root, args, input) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 1 << 28, windowsHide: true });
  return r.status === 0 ? r.stdout : null;
}

export function globToRegex(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') { out += '(?:.*/)?'; i += 2; } else { out += '.*'; i++; }
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

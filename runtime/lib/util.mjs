import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const VERSION = '1.0.0';
export const DIR = '.companybraincrew';
export const STATE_FILE = 'docs/state/STATE.md';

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

export function loadConfig(root) {
  const c = readJson(path.join(root, DIR, 'config.json'), {}) || {};
  return {
    checks: Array.isArray(c.checks) ? c.checks : [],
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

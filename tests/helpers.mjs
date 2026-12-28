import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BRAIN = path.join(SOURCE, 'runtime', 'brain.mjs');
export function project(t, files = {}, { git = true } = {}) {
  // The space in the name checks that every command quotes paths correctly.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cb test-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  for (const [f, c] of Object.entries(files)) write(root, f, c);
  if (git) { sh(root, 'init', '-q'); sh(root, 'config', 'user.email', 't@example.com'); sh(root, 'config', 'user.name', 't'); sh(root, 'config', 'commit.gpgsign', 'false'); commit(root); }
  return root;
}
export const write = (root, f, c) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), typeof c === 'string' ? c : JSON.stringify(c)); };
export const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');
export const exists = (root, f) => fs.existsSync(path.join(root, f));
export const sh = (root, ...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
export const commit = (root) => { sh(root, 'add', '-A'); sh(root, 'commit', '-qm', 'x', '--allow-empty'); };
export const cli = (cwd, ...a) => {
  const env = { ...process.env }; delete env.CLAUDE_PROJECT_DIR; delete env.CLAUDE_PLUGIN_ROOT;
  return spawnSync(process.execPath, a, { cwd, encoding: 'utf8', env });
};

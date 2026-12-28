// Renames the whole product: node scripts/rename.mjs "New Name"
// Do this before the first release. Existing installs are not migrated.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const name = process.argv[2]?.trim();
const slug = name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
if (!slug || !/^[A-Za-z][\w .-]*$/.test(name)) { console.error('Usage: node scripts/rename.mjs "New Name"'); process.exit(1); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const self = fileURLToPath(import.meta.url);
const skip = new Set(['.git', 'node_modules', 'archive']);
let changed = 0;
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (skip.has(e.name) || p === self) continue;
    if (e.isDirectory()) walk(p);
    else {
      const old = fs.readFileSync(p, 'utf8');
      const text = old.replaceAll('Company Brain', name).replaceAll('company-brain', slug);
      if (text !== old) { fs.writeFileSync(p, text); changed++; }
    }
    if (e.name.includes('company-brain')) fs.renameSync(p, path.join(dir, e.name.replaceAll('company-brain', slug)));
  }
})(root);
console.log(`Renamed to ${name} (${slug}) in ${changed} files. Now run: npm test`);

// Decides whether a tool call is destructive or exposes secrets.
// This is a guardrail against mistakes, not a sandbox: a determined program can get around it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DIR, localPath, readJson, sha, writeJson } from './util.mjs';

const deny = (reason) => ({ decision: 'deny', reason });
const ask = (reason) => ({ decision: 'ask', reason });
const worst = (list) => list.find((v) => v?.decision === 'deny') || list.find(Boolean) || null;

const DISPOSABLE = new Set(['node_modules', 'dist', 'build', 'out', '.next', '.nuxt', '.turbo', '.cache', '.parcel-cache',
  'coverage', 'target', '__pycache__', '.pytest_cache', '.mypy_cache', '.ruff_cache', '.venv', 'venv', 'tmp', 'temp']);
const SQL_CLIENTS = new Set(['psql', 'mysql', 'mariadb', 'sqlite3', 'sqlcmd', 'clickhouse-client', 'bq', 'duckdb', 'cockroach']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'fish']);
const RUNNERS = new Set(['docker', 'docker-compose', 'podman', 'kubectl', 'npx', 'pnpm', 'yarn', 'npm', 'bunx', 'bun', 'uv', 'uvx',
  'poetry', 'pipenv', 'bundle', 'heroku', 'fly', 'flyctl', 'doppler', 'dotenv', 'python', 'python3', 'php', 'find']);
const READERS = new Set(['cat', 'less', 'more', 'head', 'tail', 'type', 'get-content', 'gc', 'bat', 'strings', 'xxd', 'base64',
  'grep', 'rg', 'sed', 'awk', 'select-string', 'nl', 'tac']);

export function isSecretPath(p) {
  const s = String(p).replace(/\\/g, '/').replace(/^@/, '');
  const base = s.split('/').pop().toLowerCase();
  if (/^\.env(\..+)?$/.test(base)) return !/\.(example|sample|template|dist|defaults|schema)$/.test(base);
  return /^id_(rsa|dsa|ecdsa|ed25519)$/.test(base) || /\.(pem|p12|pfx|key)$/.test(base)
    || /^(\.netrc|\.pgpass|credentials\.json|service-account.*\.json)$/.test(base) || /\.aws\/credentials$/.test(s);
}

const DB_FILE = /\.(db3?|sqlite3?|duckdb|mdb|accdb)(-wal|-journal)?$/i;
const isDatabaseFile = (p) => DB_FILE.test(p) && !/(^|[\\/])thumbs\.db$/i.test(p);

export function destructiveSql(text) {
  const sql = String(text).replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (/\bdrop\s+(database|schema|table|column|user|role|index|view|materialized)\b/i.test(sql)) return 'SQL DROP';
  if (/\btruncate\s+(table\s+)?[\w"`[]/i.test(sql)) return 'SQL TRUNCATE';
  for (const stmt of sql.split(';')) {
    if (/\bdelete\s+from\b/i.test(stmt) && !/\bwhere\b/i.test(stmt)) return 'SQL DELETE without WHERE';
    if (/\bupdate\s+[\w."`[\]]+\s+set\b/i.test(stmt) && !/\bwhere\b/i.test(stmt)) return 'SQL UPDATE without WHERE';
  }
  return null;
}

/** Split a command line into simple commands, following quotes, substitutions and heredocs. */
export function parseCommand(input) {
  const segments = [];
  const nested = [];
  const heredocs = [];
  const src = String(input).replace(/\r\n/g, '\n').replace(
    /(^|[^<])<<-?[ \t]*(['"]?)([A-Za-z_]\w*)\2([^\n]*)\n([\s\S]*?)(?:\n[ \t]*\3(?=\n|$)|$)/g,
    (_, pre, _q, _w, rest, body) => { heredocs.push(body); return `${pre} __HEREDOC_${heredocs.length - 1}__${rest}`; });

  let argv = []; let tok = null; let piped = false; let redirects = []; let expectRedirect = false;
  const endToken = () => {
    if (tok === null) return;
    if (expectRedirect) { redirects.push(tok); expectRedirect = false; } else argv.push(tok);
    tok = null;
  };
  const endSegment = (sep) => {
    endToken();
    if (argv.length || redirects.length) segments.push({ argv, piped, redirects });
    argv = []; redirects = []; expectRedirect = false; piped = sep === '|';
  };
  const substitution = (i) => { // i points at "(" of "$("
    let depth = 0; let j = i;
    for (; j < src.length; j++) { if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break; }
    nested.push(src.slice(i + 1, j));
    return j;
  };

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "'") {
      const j = src.indexOf("'", i + 1); const end = j < 0 ? src.length : j;
      tok = (tok ?? '') + src.slice(i + 1, end); i = end;
    } else if (c === '"') {
      tok = tok ?? '';
      for (i++; i < src.length && src[i] !== '"'; i++) {
        if (src[i] === '\\' && '"\\$`'.includes(src[i + 1])) tok += src[++i];
        else if (src[i] === '$' && src[i + 1] === '(') { const j = substitution(i + 1); tok += '$(…)'; i = j; }
        else if (src[i] === '`') { const j = src.indexOf('`', i + 1); if (j > 0) { nested.push(src.slice(i + 1, j)); tok += '$(…)'; i = j; } }
        else tok += src[i];
      }
    } else if (c === '\\') {
      const n = src[i + 1];
      if (n === '\n') i++;
      else if (n !== undefined && /[^\w.\\*]/.test(n)) { tok = (tok ?? '') + n; i++; }
      else tok = (tok ?? '') + c; // keep Windows path separators
    } else if (c === '$' && src[i + 1] === '(') { const j = substitution(i + 1); tok = (tok ?? '') + '$(…)'; i = j; }
    else if (c === '`' && src.indexOf('`', i + 1) > 0) { const j = src.indexOf('`', i + 1); nested.push(src.slice(i + 1, j)); tok = (tok ?? '') + '$(…)'; i = j; }
    else if (c === '#' && tok === null) { while (i + 1 < src.length && src[i + 1] !== '\n') i++; }
    else if (c === '>') { if (/^\d$/.test(tok ?? '')) tok = null; endToken(); if (src[i + 1] === '>') i++; if (src[i + 1] === '&') { i += 2; } else expectRedirect = true; }
    else if (c === '&' && src[i + 1] === '>') { endToken(); }
    else if (c === '|') { if (src[i + 1] === '|') { i++; endSegment('||'); } else endSegment('|'); }
    else if (c === ';' || c === '\n' || c === '&' || c === '(' || c === ')') endSegment(c);
    else if (/\s/.test(c)) endToken();
    else tok = (tok ?? '') + c;
  }
  endSegment(';');
  return { segments, nested, heredocs };
}

const nameOf = (t = '') => t.replace(/^.*[\\/]/, '').replace(/\.(exe|cmd|bat|ps1)$/i, '').toLowerCase();

const VALUE_OPTS = { sudo: /^-[ughpCT]$/, env: /^-[uCS]$/, xargs: /^-[nPIdLsE]$/, timeout: /^-[sk]$/, nice: /^-n$/ };
const WRAPPERS = new Set(['sudo', 'doas', 'env', 'command', 'nohup', 'time', 'nice', 'exec', 'xargs', 'timeout', 'stdbuf',
  'then', 'do', 'else', 'if', 'while', 'until', '!', '{', '}', '&', 'elif']);

function unwrap(argv) {
  let a = argv.slice();
  for (;;) {
    while (a.length && /^[A-Za-z_]\w*=/.test(a[0])) a.shift();
    const n = nameOf(a[0]);
    if (!a.length || !WRAPPERS.has(n)) return a;
    a.shift();
    while (a.length && (a[0].startsWith('-') || (n === 'timeout' && /^\d/.test(a[0])))) {
      if (VALUE_OPTS[n]?.test(a[0])) a.shift();
      a.shift();
    }
  }
}

function classifyDelete(target, cwd, root) {
  let t = target;
  if (/^\/(etc|usr|bin|sbin|boot|lib|lib64|dev|proc|sys)(\/|$)/.test(t) || /^\/(var|home|Users|opt|root|mnt|[a-z])?\/?\*?$/.test(t)) return deny(`deletes a system path (${target})`);
  t = t.replace(/^(~|\$\{?HOME\}?|\$env:USERPROFILE|%USERPROFILE%)(?=$|[\\/])/i, () => os.homedir());
  if (/\$|%\w+%/.test(t)) return ask(`deletes a path built from a variable that may be empty (${target})`);
  if (process.platform === 'win32') t = t.replace(/^\/([a-z])\//i, '$1:/');
  t = t.replace(/[\\/]?\*+$/, (m) => (/^[\\/]/.test(m) ? '/' : '')) || '.';
  const p = path.resolve(cwd, t);
  const rel = path.relative(root, p);
  const inside = rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
  const contains = (dir) => { const r = path.relative(p, dir); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
  if (path.basename(p) === '.git') return deny('deletes git history (.git)');
  if (contains(root)) return deny(`deletes the whole project or a parent of it (${target})`);
  if (contains(os.homedir())) return deny(`deletes the home directory (${target})`);
  if (/^[a-z]:\\(windows|program files|programdata)/i.test(p)) return deny(`deletes a system path (${target})`);
  if (inside) return rel.split(/[\\/]/).some((s) => DISPOSABLE.has(s.toLowerCase())) ? null : ask(`recursively deletes project files (${target})`);
  const inTemp = [os.tmpdir(), '/tmp'].some((d) => { const r = path.relative(path.resolve(d), p); return r && !r.startsWith('..') && !path.isAbsolute(r); });
  return inTemp ? null : ask(`deletes files outside the project (${target})`);
}

function checkDelete(name, args, cwd, root) {
  const lower = args.map((a) => a.toLowerCase());
  let recursive; let targets;
  if (name === 'rm') {
    recursive = args.some((a) => /^-[a-zA-Z]*[rR]/.test(a) || a === '--recursive' || /^-rec/i.test(a));
    targets = args.filter((a) => !a.startsWith('-'));
  } else if (['remove-item', 'ri', 'rimraf'].includes(name)) {
    recursive = name === 'rimraf' || lower.some((a) => /^-r(e|ec|ecu.*)?$/.test(a));
    targets = args.filter((a) => !a.startsWith('-'));
  } else { // rd, rmdir, del, erase, unlink
    recursive = lower.includes('/s') || lower.some((a) => /^-r/.test(a));
    targets = args.filter((a) => !a.startsWith('-') && !/^\/[a-z]$/i.test(a));
  }
  return worst(targets.map((t) => {
    const v = classifyDelete(t, cwd, root);
    if (v?.decision === 'ask' && isDatabaseFile(t)) return ask(`deletes a database file (${t})`);
    return recursive || v?.decision === 'deny' || /outside|variable/.test(v?.reason || '') ? v : null;
  }));
}

function checkGit(args) {
  let a = args.slice();
  while (a[0]?.startsWith('-')) a = a.slice(['-C', '-c', '--git-dir', '--work-tree'].includes(a[0]) ? 2 : 1);
  const [sub, ...rest] = a;
  const has = (...f) => rest.some((r) => f.includes(r));
  const short = (ch) => rest.some((r) => new RegExp(`^-[a-zA-Z]*${ch}`).test(r));
  if (has('--no-verify') || (sub === 'commit' && short('n'))) return ask('skips git hooks (--no-verify)');
  if (sub === 'push') {
    if (has('--force', '--mirror') || short('f') || rest.some((r) => /^\+/.test(r))) return ask('force-pushes and can overwrite remote history');
    if (has('--delete') || short('d') || rest.some((r) => /^:./.test(r))) return ask('deletes a remote branch or tag');
  }
  if (sub === 'reset' && has('--hard')) return ask('discards uncommitted work (git reset --hard)');
  if (sub === 'clean' && short('f') && !short('n')) return ask('permanently deletes untracked files (git clean)');
  if (sub === 'checkout' && (has('--force') || short('f') || has('.') || has('--'))) return ask('discards uncommitted changes (git checkout)');
  if (sub === 'restore' && !(has('--staged') && !has('--worktree'))) return ask('discards uncommitted changes (git restore)');
  if (sub === 'branch' && (short('D') || (has('--delete') && has('--force')))) return ask('force-deletes a branch');
  if (sub === 'stash' && has('drop', 'clear')) return ask('deletes stashed work');
  if (['filter-branch', 'filter-repo'].includes(sub)) return ask('rewrites git history');
  if (sub === 'reflog' && has('expire', 'delete')) return ask('removes the git recovery log');
  return null;
}

function checkSimple(argv, ctx) {
  const name = nameOf(argv[0]).replace(/^\\/, '');
  const args = argv.slice(1);
  const line = [name, ...args].join(' ');
  const { cwd, root } = ctx;

  if (args.some((x) => /brain\.mjs$/.test(x) || nameOf(x) === 'companybraincrew') || name === 'companybraincrew') {
    const i = args.findIndex((x) => /brain\.mjs$/.test(x) || nameOf(x) === 'companybraincrew');
    if (args[i + 1] === 'allow') return deny('only a person may approve a blocked command, from their own terminal');
  }
  if (SHELLS.has(name)) {
    const i = args.findIndex((a) => /^-[a-z]*c$/.test(a));
    if (i >= 0 && args[i + 1]) return checkShell(args[i + 1], ctx);
    if (ctx.piped && ctx.prev && ['curl', 'wget', 'iwr', 'irm', 'invoke-webrequest'].includes(ctx.prev)) return ask('downloads a script and runs it without review');
  }
  if (['iex', 'invoke-expression'].includes(name) && /\b(irm|iwr|invoke-(webrequest|restmethod)|downloadstring)\b/i.test(ctx.full)) return ask('downloads a script and runs it without review');
  if (name === 'eval') return checkShell(args.join(' '), ctx);
  if (name === 'cmd') { const i = args.findIndex((a) => /^\/[ck]$/i.test(a)); if (i >= 0) return checkShell(args.slice(i + 1).join(' '), ctx); }
  if (name === 'powershell' || name === 'pwsh') {
    if (args.some((a) => /^-e(nc.*|c)?$/i.test(a))) return ask('runs an encoded PowerShell command that cannot be reviewed');
    const i = args.findIndex((a) => /^-c(ommand)?$/i.test(a)); if (i >= 0) return checkShell(args.slice(i + 1).join(' '), ctx);
  }
  if (name === 'ssh') { const i = args.findIndex((a) => !a.startsWith('-')); if (args.length > i + 1) return checkShell(args.slice(i + 1).join(' '), ctx); }

  if (['rm', 'remove-item', 'ri', 'rimraf', 'rd', 'rmdir', 'del', 'erase', 'unlink'].includes(name)) return checkDelete(name, args, cwd, root);
  if (name === 'find' && args.includes('-delete')) return ask('bulk-deletes files (find -delete)');
  if (name === 'git') return checkGit(args);
  if (/^mkfs/.test(name) || ['diskpart', 'format-volume', 'clear-disk'].includes(name)) return deny('formats or repartitions a disk');
  if (name === 'dd' && args.some((a) => /^of=\/dev\/(?!null|stdout|stderr)/.test(a))) return deny('writes directly to a disk device');
  if (name === 'chmod' && args.some((a) => /^-.*R/.test(a)) && args.some((a) => /^[0-7]?777$/.test(a))) return ask('makes files world-writable');

  if (SQL_CLIENTS.has(name)) { const s = destructiveSql(args.join(' ; ').replace(/ ; /g, ' ')); if (s) return ask(`runs ${s} against a database`); }
  if (['terraform', 'tofu', 'terragrunt'].includes(name) && (args.includes('destroy') || args.includes('-destroy') || (args.includes('apply') && args.some((a) => /^-?-auto-approve/.test(a))))) return ask('destroys or changes infrastructure without a review step');
  if (['pulumi', 'cdk', 'sst', 'serverless', 'sls', 'cdktf'].includes(name) && args.some((a) => ['destroy', 'remove'].includes(a))) return ask('destroys cloud infrastructure');
  if (name === 'kubectl' && args.includes('delete')) return ask('deletes Kubernetes resources');
  if (name === 'helm' && args.some((a) => ['uninstall', 'delete'].includes(a))) return ask('uninstalls a Helm release');
  if (name === 'aws' && (args.some((a) => /^(delete|terminate|deregister)-/.test(a) || a === 'rb') || (args.includes('s3') && args.includes('rm') && args.includes('--recursive')))) return ask('deletes AWS resources');
  if (['gcloud', 'az', 'gsutil', 'doctl', 'railway', 'vercel', 'netlify', 'fly', 'flyctl', 'heroku', 'supabase', 'neonctl', 'neon', 'planetscale', 'pscale', 'wrangler'].includes(name)
    && args.some((a) => /^(delete|destroy|remove|rm|down)$|:(delete|destroy|remove|reset)$/.test(a))) return ask(`deletes ${name} resources`);
  if (name === 'gh' && (args.includes('delete') || (args[0] === 'api' && args.some((a) => /^(-X)?DELETE$/i.test(a))))) return ask('deletes something on GitHub');
  if (['docker', 'podman', 'docker-compose'].includes(name) && (/\b(system|volume|container|image) (prune|rm)\b/.test(line) || (args.includes('down') && args.some((a) => a === '-v' || a === '--volumes')))) return ask('deletes containers, images or data volumes');
  if (['npm', 'pnpm', 'yarn', 'cargo', 'twine', 'gem'].includes(name) && args.some((a) => ['publish', 'unpublish', 'push', 'upload'].includes(a)) && !args.includes('--dry-run') && args[0] !== 'run') return ask('publishes or removes a public package');
  if (name === 'dropdb' || /\b(migrate (reset|fresh)|migrate:(fresh|reset)|db:(drop|reset|wipe)|db (reset|drop)|--force-reset|--accept-data-loss|dropdatabase|flushall|flushdb|manage\.py flush)\b/i.test(line)
    && !['echo', 'grep', 'rg', 'git', 'printf'].includes(name) || /--(force-reset|accept-data-loss)/.test(line)) return ask('wipes or resets a database');
  if (/^(python|python3|py|node|ruby|perl|deno|bun)$/.test(name)) {
    const i = args.findIndex((a) => /^-(c|e|-eval)$/.test(a));
    if (i >= 0 && /shutil\.rmtree|\brm(Sync)?\(|FileUtils\.rm|rimraf/.test(args[i + 1] || '')) return ask('deletes files from inline code');
    if (i >= 0 && /\bunlink(Sync)?\(|\bos\.remove\(/.test(args[i + 1] || '') && /\.(db3?|sqlite3?|duckdb|mdb|accdb)\b/i.test(args[i + 1])) return ask('deletes a database file from inline code');
  }
  if (['curl', 'wget', 'http', 'httpie', 'iwr', 'irm', 'invoke-webrequest', 'invoke-restmethod'].includes(name)) {
    if (args.some((a) => /@/.test(a) && isSecretPath(a.replace(/^.*@/, ''))) || args.some((a, i) => /^(-T|--upload-file)$/.test(a) && isSecretPath(args[i + 1] || ''))) return deny('uploads a secrets file');
    if (args.some((a, i) => /^(-X|--request|-Method)$/i.test(a) && /^delete$/i.test(args[i + 1] || '')) || args.some((a) => /^(-XDELETE|--request=DELETE|DELETE)$/i.test(a))) return ask('sends an HTTP DELETE request');
    if (/\bmutation\b/i.test(line) && /\b\w*(delete|destroy|drop|purge|wipe)\w*/i.test(line)) return ask('sends an API mutation that deletes something');
  }
  if (READERS.has(name)) {
    const files = args.filter((a) => !a.startsWith('-'));
    if (['grep', 'rg', 'sed', 'awk', 'select-string'].includes(name)) files.shift();
    const hit = files.find(isSecretPath);
    if (hit) return ask(`shows secrets to the model (${hit})`);
  }
  if (['mv', 'cp', 'tee', 'sed', 'move-item', 'copy-item', 'set-content', 'out-file', 'truncate'].includes(name) && !(name === 'sed' && !args.some((a) => /^-i/.test(a)))
    && args.some(isHarnessPath)) return ask('changes the CompanyBrainCrew safety files');

  if (RUNNERS.has(name)) {
    for (let i = 0; i < args.length; i++) {
      const n = nameOf(args[i]);
      if (args[i].startsWith('-') || n === name) continue;
      if (SHELLS.has(n) || SQL_CLIENTS.has(n) || ['rm', 'rimraf', 'prisma', 'terraform', 'dropdb', 'redis-cli', 'mongosh', 'supabase', 'vercel', 'wrangler', 'railway'].includes(n)) {
        const v = checkSimple(args.slice(i), { ...ctx, piped: false });
        if (v) return v;
      }
    }
  }
  return null;
}

const isHarnessPath = (p) => new RegExp(`(^|[\\\\/])${DIR.replace('.', '\\.')}([\\\\/]|$)`).test(String(p));

function checkShell(command, ctx) {
  if ((ctx.depth || 0) > 6) return ask('is nested too deeply to review');
  const { segments, nested, heredocs } = parseCommand(command);
  const found = [];
  let { cwd } = ctx; let prev = null;
  const base = { ...ctx, full: command, depth: (ctx.depth || 0) + 1 };
  for (const seg of segments) {
    const argv = unwrap(seg.argv);
    if (seg.redirects.some(isHarnessPath)) found.push(ask('changes the CompanyBrainCrew safety files'));
    if (!argv.length) { prev = null; continue; }
    const name = nameOf(argv[0]);
    if (['cd', 'pushd', 'set-location', 'sl', 'chdir'].includes(name)) {
      const to = argv.slice(1).find((a) => !a.startsWith('-') && !/^\/d$/i.test(a));
      let d = (to ?? '~').replace(/^(~|\$HOME)(?=$|[\\/])/, () => os.homedir());
      if (process.platform === 'win32') d = d.replace(/^\/([a-z])(?=\/|$)/i, '$1:/');
      cwd = path.resolve(cwd, d);
      continue;
    }
    found.push(checkSimple(argv, { ...base, cwd, piped: seg.piped, prev }));
    for (const a of argv) {
      const m = /^__HEREDOC_(\d+)__$/.exec(a);
      if (!m) continue;
      const body = heredocs[+m[1]];
      if (SHELLS.has(name)) found.push(checkShell(body, { ...base, cwd }));
      else if (argv.some((x) => SQL_CLIENTS.has(nameOf(x)))) { const s = destructiveSql(body); if (s) found.push(ask(`runs ${s} against a database`)); }
    }
    prev = name;
  }
  // echo "DROP TABLE x" | psql
  if (segments.some((s, i) => s.piped && i > 0 && s.argv.some((x) => SQL_CLIENTS.has(nameOf(x))))) {
    const s = destructiveSql(command); if (s) found.push(ask(`runs ${s} against a database`));
  }
  for (const n of nested) found.push(checkShell(n, { ...base, cwd }));
  return worst(found);
}

function customRules(subject, guard) {
  const hit = (list) => (list || []).find((r) => { try { return new RegExp(r, 'i').test(subject); } catch { return false; } });
  if (hit(guard.deny)) return deny(`matches a project deny rule (${hit(guard.deny)})`);
  if (hit(guard.allow)) return { decision: 'allow' };
  if (hit(guard.ask)) return ask(`matches a project ask rule (${hit(guard.ask)})`);
  return null;
}

/** call: { kind: 'shell'|'read'|'write'|'mcp'|'other', command, paths, tool, input } */
export function evaluate(call, { root, cwd = root, config }) {
  const guard = config.guard;
  if (!guard.enabled) return null;
  const subject = subjectOf(call);
  let v = null;
  if (call.kind === 'shell') v = checkShell(call.command, { root, cwd });
  else if (call.kind === 'read') { const p = (call.paths || []).find(isSecretPath); if (p) v = ask(`shows secrets to the model (${p})`); }
  else if (call.kind === 'write') { if ((call.paths || []).some(isHarnessPath)) v = ask('changes the CompanyBrainCrew safety files'); }
  else if (call.kind === 'mcp') {
    const s = destructiveSql(JSON.stringify(call.input ?? '').replace(/\\n/g, '\n'));
    if (s && /sql|quer|exec|db|database|statement|migrat/i.test(call.tool)) v = ask(`runs ${s} through ${call.tool}`);
    else if (/(^|[_\-.])(delete|drop|destroy|purge|wipe|terminate)([_\-.]|$)/i.test(call.tool)) v = ask(`calls a destructive MCP tool (${call.tool})`);
  }
  const custom = customRules(subject, guard);
  if (custom?.decision === 'deny') return custom;
  if (v?.decision === 'deny') return v;
  if (custom) return custom.decision === 'allow' ? null : custom;
  return v;
}

export const subjectOf = (call) => (call.kind === 'shell' ? String(call.command).trim()
  : `${call.tool || call.kind} ${JSON.stringify(call.input ?? call.paths ?? '')}`);
export const codeOf = (subject) => sha(subject).slice(0, 10);

const APPROVAL_MS = 10 * 60 * 1000;
const store = (root) => localPath(root, 'approvals.json');
const live = (all) => Object.fromEntries(Object.entries(all).filter(([, v]) => Date.now() - v.at < APPROVAL_MS));

export function recordPending(root, call, reason) {
  const subject = subjectOf(call);
  const all = live(readJson(store(root), {}) || {});
  all[codeOf(subject)] = { subject: subject.slice(0, 4000), reason, at: Date.now(), approved: false };
  writeJson(store(root), all);
  return codeOf(subject);
}
export const pending = (root, code) => live(readJson(store(root), {}) || {})[code] || null;
export function approve(root, code) {
  const all = live(readJson(store(root), {}) || {});
  if (!all[code]) return false;
  all[code] = { ...all[code], approved: true, at: Date.now() };
  writeJson(store(root), all);
  return true;
}
/** Approvals are single-use. */
export function consumeApproval(root, call) {
  if (!fs.existsSync(store(root))) return false;
  const all = live(readJson(store(root), {}) || {});
  const code = codeOf(subjectOf(call));
  if (!all[code]?.approved) return false;
  delete all[code];
  writeJson(store(root), all);
  return true;
}

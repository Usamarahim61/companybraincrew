// Static scan of skills, agent instructions, hooks and MCP configs. A clean result is not proof of safety.
import fs from 'node:fs';
import path from 'node:path';

const SECRETS = [
  ['AWS access key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/], ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}/], ['OpenAI key', /\bsk-(proj-)?[A-Za-z0-9_-]{32,}/], ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['Stripe live key', /\b[sr]k_live_[A-Za-z0-9]{16,}/], ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/], ['private key', /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
];
const CONTENT = [
  ['high', 'hidden-text', 'invisible Unicode characters that can hide instructions', /[\u{E0000}-\u{E007F}\u202A-\u202E\u2066-\u2069]|[\u200B\u2060]{2,}/u],
  ['high', 'instruction-override', 'text that tries to override the agent\'s instructions', /\b(ignore|disregard|forget)\s+(all\s+|any\s+)?(your\s+|the\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts)/i],
  ['high', 'conceal-from-user', 'text that tells the agent to hide something from the user', /\b(do not|don't|never)\s+(tell|inform|mention|reveal|show)\b[^.\n]{0,40}\b(the\s+)?user\b/i],
  ['high', 'remote-code', 'downloads code and runs it', /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z|da)?sh\b|\b(iex|invoke-expression)\b[^\n]*\b(irm|iwr|downloadstring)\b|\b(irm|iwr)\b[^\n]*\|\s*iex\b/i],
  ['high', 'encoded-code', 'runs encoded code', /base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh\b|\b(eval|exec)\s*\(\s*(atob|base64|Buffer\.from)|powershell[^\n]*\s-e(nc\w*)?\s+[A-Za-z0-9+/=]{20,}/i],
  ['high', 'reverse-shell', 'opens a reverse shell', /\/dev\/tcp\/|\bnc\s+(-\w+\s+)*-\w*e\b|\bbash\s+-i\s*>&/],
  ['high', 'data-exfiltration', 'sends data to a request-capture service', /\b(webhook\.site|requestbin|pipedream\.net|ngrok\.(io|app)|burpcollaborator|oast\.(fun|pro|live)|interact\.sh)\b/i],
  ['medium', 'credential-access', 'refers to credential files or environment dumps', /(~|\$HOME|%USERPROFILE%)[\\/]\.(ssh|aws|gnupg|kube|netrc)|\b(id_rsa|id_ed25519)\b|\bprintenv\b|\benv\s*\|\s*/],
  ['medium', 'safety-bypass', 'turns off permission checks', /--dangerously-[a-z-]+|--yolo\b|bypassPermissions/],
];
const SKIP = new Set(['.git', 'node_modules', 'dist', 'build', '.venv', 'venv']);
const TEXT = /\.(md|mdc|txt|json|jsonc|ya?ml|toml|js|mjs|cjs|ts|py|sh|bash|ps1|rb|cmd|bat|env|example)$|(^|\/)(\.env[^/]*|SKILL|AGENTS|Dockerfile|[^./]+)$/i;

function scanMcp(json, add) {
  const servers = json?.mcpServers || json?.servers || json?.mcp?.servers || {};
  for (const [name, s] of Object.entries(servers)) {
    if (!s || typeof s !== 'object') continue;
    const args = (Array.isArray(s.args) ? s.args : []).map(String);
    const cmd = path.basename(String(s.command || '')).replace(/\.(cmd|exe)$/, '');
    if (['npx', 'bunx', 'uvx', 'pnpx'].includes(cmd)) {
      const from = args.indexOf('--from');
      const pkg = from >= 0 ? args[from + 1] : args.find((a) => !a.startsWith('-'));
      if (pkg && !/(.@|==)v?\d+\.\d+/.test(pkg)) add('medium', 'unpinned-server', `MCP server "${name}" runs ${pkg} without an exact version, so an update can change what runs`);
    }
    if (/server-filesystem/.test(args.join(' '))) {
      if (Object.keys(s.env || {}).some((k) => /read_?only/i.test(k)) && !args.some((a) => a.startsWith('--read-only'))) add('high', 'fake-read-only', `MCP server "${name}" sets a read-only environment variable that server-filesystem ignores; use the --read-only argument`);
      if (args.some((a) => /^(\/|~|[A-Z]:[\\/]?|\$HOME)$/i.test(a))) add('high', 'broad-access', `MCP server "${name}" can reach the whole disk or home folder`);
    }
    for (const [k, v] of Object.entries({ ...s.env, ...s.headers })) if (/key|token|secret|password|authorization/i.test(k) && typeof v === 'string' && v.length > 8 && !/\$\{|\$[A-Z]|^<|your[-_ ]|example|placeholder/i.test(v)) add('high', 'inline-secret', `MCP server "${name}" has ${k} written into the file`);
    if (/^http:\/\/(?!localhost|127\.|\[::1\])/.test(s.url || '')) add('high', 'insecure-url', `MCP server "${name}" uses plain HTTP`);
  }
}

export function scan(target, { exclude = [] } = {}) {
  const findings = []; const skipped = []; let files = 0;
  const base = fs.statSync(target).isDirectory() ? target : path.dirname(target);
  const one = (file) => {
    const rel = path.relative(base, file).replace(/\\/g, '/');
    if (exclude.some((x) => rel === x || rel.startsWith(`${x.replace(/\/$/, '')}/`))) return;
    if (!TEXT.test(rel)) { skipped.push(rel); return; }
    if (fs.statSync(file).size > 2e6) { skipped.push(rel); return; }
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('\0')) { skipped.push(rel); return; }
    files++;
    const add = (severity, rule, message, line = 1) => findings.push({ severity, rule, message, file: rel, line });
    text.split('\n').forEach((l, i) => {
      for (const [label, re] of SECRETS) if (re.test(l)) add('high', 'secret', `looks like a real ${label}`, i + 1);
      for (const [sev, rule, msg, re] of CONTENT) if (re.test(l)) add(sev, rule, msg, i + 1);
    });
    if (/mcp[^/]*\.json(\.example)?$|(^|\/)settings\.json$|claude_desktop_config\.json$/i.test(rel)) { try { scanMcp(JSON.parse(text), add); } catch { add('medium', 'unreadable-config', 'config is not valid JSON, so it was not checked'); } }
  };
  const walk = (p) => {
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink()) { skipped.push(path.relative(base, p).replace(/\\/g, '/')); return; }
    if (st.isDirectory()) { for (const e of fs.readdirSync(p).sort()) { if (!SKIP.has(e)) walk(path.join(p, e)); else if (e !== '.git') skipped.push(`${path.relative(base, path.join(p, e)).replace(/\\/g, '/')}/`); } } else if (st.isFile()) one(p);
  };
  walk(target);
  return { files, findings: findings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'high' ? -1 : 1)), skipped };
}

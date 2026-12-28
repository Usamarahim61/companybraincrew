#!/usr/bin/env node
// Copyright (c) 2026 Ch Usama Rahim. Free to use under the CompanyBrainCrew Free Use License. Resale and republishing are not allowed.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { VERSION, findRoot, isInstalled } from './lib/util.mjs';

const HELP = `CompanyBrainCrew ${VERSION}

  init [folder] [--harness claude,codex,antigravity,cursor,gemini|all] [--dry-run] [--force]
                      add it to a project (safe to run again to upgrade)
  verify              run the project's checks and record the result
  prove <test file> [--base <commit>] [-- <command>]
                      check that a test fails on the old code and passes on the new
  status              show the handoff notes and whether the current files are verified
  doctor              test that the hooks really work in each harness
  scan <path>         look for risky content in a skill, plugin or MCP config
  allow <code>        approve one blocked command, once, within 10 minutes
  uninstall [folder]  remove it; your notes and your own edits stay
`;
const out = (s) => process.stdout.write(`${s}\n`);
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n) => rest.includes(n);
const value = (n) => { const eq = rest.find((a) => a.startsWith(`${n}=`)); return eq ? eq.slice(n.length + 1) : rest[rest.indexOf(n) + 1 || Infinity]; };
const positional = rest.filter((a, i) => !a.startsWith('--') && rest[i - 1] !== '--harness' && rest[i - 1] !== '--exclude');
const needInstall = (root) => { if (!isInstalled(root)) throw new Error('CompanyBrainCrew is not installed in this project. Run init first.'); return root; };

async function main() {
  if (cmd === 'hook') {
    const { runHook } = await import('./lib/hooks.mjs');
    let input = ''; for await (const c of process.stdin) input += c;
    const r = runHook(rest[0], rest[1], input);
    if (r) process.stdout.write(JSON.stringify(r));
    return 0;
  }
  if (cmd === 'init') {
    const { init, detectHarnesses, HARNESS_FILES } = await import('./lib/install.mjs');
    const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    if (!fs.existsSync(path.join(source, 'templates', 'AGENTS.block.md'))) throw new Error('Run init from the downloaded CompanyBrainCrew folder, not from the copy inside a project.');
    const root = path.resolve(positional[0] || '.');
    if (!fs.existsSync(root)) throw new Error(`Folder not found: ${root}`);
    if (root === source) throw new Error('This is the CompanyBrainCrew folder itself. Give the path of the project to install into.');
    const asked = value('--harness');
    const harnesses = !asked ? detectHarnesses(root) : asked === 'all' ? Object.keys(HARNESS_FILES) : asked.split(',').map((s) => s.trim()).filter(Boolean);
    const bad = harnesses.filter((h) => !HARNESS_FILES[h]);
    if (bad.length) throw new Error(`Unknown harness: ${bad.join(', ')}. Choose from ${Object.keys(HARNESS_FILES).join(', ')}.`);
    const r = init(root, { source, harnesses, dryRun: flag('--dry-run'), force: flag('--force') });
    if (r.errors.length) { r.errors.forEach((e) => out(`ERROR ${e}`)); out('Nothing was changed.'); return 1; }
    out(`${flag('--dry-run') ? 'Would set up' : 'Set up'} ${harnesses.join(', ')} in ${root}`);
    out(`${r.written.length} files ${flag('--dry-run') ? 'would be written' : 'written'}, ${r.unchanged.length} already up to date`);
    if (flag('--dry-run')) r.written.forEach((f) => out(`  ${f}`));
    if (r.kept.length) out(`Kept your version of: ${r.kept.join(', ')} (use --force to replace)`);
    out(r.checks.length ? `Checks: ${r.checks.map((c) => c.command).join(' | ')}` : 'No test, lint or build command found yet. Common ones are picked up when you add them to the project. You can also set "checks" in .companybraincrew/config.json.');
    if (!flag('--dry-run')) out('Next: node .companybraincrew/brain.mjs doctor');
    return 0;
  }
  if (cmd === 'uninstall') {
    const { uninstall } = await import('./lib/install.mjs');
    const r = uninstall(path.resolve(positional[0] || findRoot()));
    out(`Removed ${r.removed.length} items. Your handoff notes in docs/state were left in place.`);
    if (r.kept.length) out(`Kept because you edited them: ${r.kept.join(', ')}`);
    return 0;
  }
  if (cmd === 'verify') {
    const { verify } = await import('./lib/verify.mjs');
    const r = await verify(needInstall(findRoot()), out);
    if (r.status === 'unconfigured') { out('NOT VERIFIED: no test, lint or build command found. Add one to the project, or set "checks" in .companybraincrew/config.json'); return 2; }
    r.warnings.forEach((w) => out(`WARNING ${w}`));
    if (r.status === 'unstable') out(`NOT VERIFIED: files changed while the checks ran (${r.changedDuringRun.slice(0, 5).join(', ')}). Run verify again. If a check generates these files, add them to .gitignore or verify.ignore.`);
    else out(r.status === 'pass' ? `VERIFIED: ${r.checks.length} of ${r.checks.length} checks passed` : `NOT VERIFIED: ${r.checks.filter((c) => !c.pass).length} of ${r.checks.length} checks failed`);
    return r.status === 'pass' ? 0 : 1;
  }
  if (cmd === 'prove') {
    const { prove } = await import('./lib/prove.mjs');
    const cut = rest.indexOf('--');
    const mine = cut < 0 ? rest : rest.slice(0, cut);
    const command = cut < 0 ? '' : rest.slice(cut + 1).map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ');
    const b = mine.indexOf('--base');
    if (b >= 0 && !mine[b + 1]) throw new Error('Give a commit after --base');
    const base = b >= 0 ? mine[b + 1] : 'HEAD';
    const files = mine.filter((a, i) => !a.startsWith('--') && (b < 0 || i !== b + 1));
    const r = await prove(findRoot(), { files, command, base });
    if (r.tail) out(r.tail);
    out({ proven: `PROVEN: the test fails on the old code (${base}) and passes now. Read the failure above: it must be about the missing behaviour, not a typo or a missing file.`,
      'passes-before': `NOT PROVEN: the test also passes on the old code (${base}), so it does not show that the change works. If the change is already committed, use --base with the commit before it.`,
      'fails-now': 'NOT PROVEN: the test fails on the current code.', timeout: 'NOT PROVEN: the test timed out on the old code.' }[r.status]);
    return r.status === 'proven' ? 0 : 1;
  }
  if (cmd === 'status') {
    const { sessionContext } = await import('./lib/hooks.mjs');
    out(sessionContext(needInstall(findRoot())));
    return 0;
  }
  if (cmd === 'doctor') {
    const { doctor } = await import('./lib/doctor.mjs');
    const r = doctor(findRoot());
    r.forEach((x) => out(`${x.level.toUpperCase().padEnd(5)}${x.text}`));
    const bad = r.filter((x) => x.level === 'fail').length;
    out(bad ? `${bad} problem(s) to fix` : 'Working');
    return bad ? 1 : 0;
  }
  if (cmd === 'scan') {
    if (!positional[0]) throw new Error('Give a file or folder to scan');
    if (!fs.existsSync(positional[0])) throw new Error(`Not found: ${positional[0]}`);
    const { scan } = await import('./lib/scan.mjs');
    const r = scan(path.resolve(positional[0]), { exclude: (value('--exclude') || '').split(',').filter(Boolean) });
    r.findings.forEach((f) => out(`${f.severity.toUpperCase().padEnd(7)}${f.file}:${f.line}  ${f.message}`));
    if (r.skipped.length) out(`Not scanned (${r.skipped.length}): ${r.skipped.slice(0, 10).join(', ')}${r.skipped.length > 10 ? ', …' : ''}`);
    out(`${r.files} files scanned, ${r.findings.length} findings. A clean scan does not prove a skill is safe; read it before you install it.`);
    return r.findings.some((f) => f.severity === 'high') ? 1 : 0;
  }
  if (cmd === 'allow') {
    const root = needInstall(findRoot());
    const { pending, approve } = await import('./lib/guard.mjs');
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('allow works only when a person runs it in a terminal');
    const p = pending(root, positional[0]);
    if (!p) throw new Error('No blocked command with that code in the last 10 minutes');
    out(`This ${p.reason}:\n\n  ${p.subject}\n`);
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('Allow it to run once? Type yes: ');
    rl.close();
    if (answer.trim().toLowerCase() !== 'yes') { out('Not allowed'); return 1; }
    approve(root, positional[0]);
    out('Allowed once, for the next 10 minutes. Tell the agent to try again.');
    return 0;
  }
  if (cmd === '--version' || cmd === '-v') { out(VERSION); return 0; }
  out(HELP);
  return cmd && !['help', '--help', '-h'].includes(cmd) ? 1 : 0;
}

main().then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(`Error: ${e.message}\n`); process.exitCode = 1; });

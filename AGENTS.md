# CompanyBrainCrew

Safety, memory and verification for AI coding agents. A dependency-free Node runtime plus portable skills.

## Commands

- Test everything: `npm test`
- Test one area: `node --test tests/guard.test.mjs`
- Scan what we ship: `node runtime/brain.mjs scan skills`
- Try an install: `node runtime/brain.mjs init <some-test-project> --harness all`, then run `doctor` there

## Layout

- `runtime/brain.mjs`: the command line. `runtime/lib/`: guard, verify, hooks, install, doctor, scan.
- `skills/`: one folder per skill. `templates/`: text written into user projects.
- `hooks/`, `.claude-plugin/`: the Claude Code plugin.
- `docs/adr/`: decisions. `docs/playbooks/`: QA and MCP checklists. `docs/archive/` and `docs/state/`: local only, not in git.

## Rules

- No runtime dependencies. It must run on Node 18, on Windows, macOS and Linux.
- An error in the guard blocks the action. An error in any other hook must never block the user.
- Every new guard rule needs a test for what it catches and a test for something similar that it must allow.
- The installer must never overwrite or delete something the user wrote.
- Hook formats differ by vendor and change often. Check the vendor's current documentation before editing `hooks.mjs` or `HARNESS_FILES`.
- Keep the version the same in `package.json`, `.claude-plugin/plugin.json` and `runtime/lib/util.mjs`.
- Keep each skill under 500 words, with a name that says what it does. Some tools show the agent only the name.
- Never commit secrets, personal data or client details.
- Ask a person before publishing, deploying or any other external side effect.

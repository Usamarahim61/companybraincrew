# CompanyBrainCrew

**Your AI coding agent says "done". CompanyBrainCrew makes it prove it.**

It adds three things to the coding agent you already use: a guard that stops destructive commands, a memory that survives between sessions and tools, and a gate that catches unverified work. It runs on your machine, has no dependencies and sends nothing anywhere.

## What it fixes

| The problem | What CompanyBrainCrew does |
| --- | --- |
| The agent says tests pass when they were never run | When the agent tries to finish with changed, unchecked files, it is sent back to run your real checks. A pass counts only for the exact files that were checked. |
| Tests are skipped or weakened to get a pass | `verify` warns about skipped, narrowed or deleted tests and checks forced to succeed. |
| A new test passes, but would have passed without the fix too | `prove` runs the test on the old code and the new code. It must fail on the first and pass on the second. |
| Long work is forgotten halfway | Plans are saved as a task list. Each new session is told what is done and what comes next. |
| A new session, or another tool, starts from zero | Handoff notes in `docs/state/STATE.md` load at the start of every session, in every supported tool. |
| The agent deletes a database, a folder or git history | Risky commands are stopped or need your approval, including inside scripts, pipes and `bash -c`. |
| Secrets end up in the chat | Reading `.env` and key files needs your approval. Uploading them is blocked. |
| A skill or MCP server hides something harmful | `scan` looks for hidden text, credential theft, remote code and unsafe MCP settings. |
| Code is almost right, or does more than you asked | Short skills for exploring ideas, planning, tests, debugging, review and scope. |

## Install

You need [Node.js](https://nodejs.org) 18 or newer. From this folder, run:

```sh
node runtime/brain.mjs init path/to/your/project
```

It detects the tools the project uses. To choose them yourself, add `--harness claude,codex,antigravity,cursor,gemini`, or `--harness all`. Add `--dry-run` to see what would change first.

Then test it from inside your project:

```sh
node .companybraincrew/brain.mjs doctor
```

Commit the new files so your whole team is covered. Your own settings, rules and skills are kept, and running `init` again upgrades safely.

**One step you must do yourself:** Codex runs hooks only after you approve them in `/hooks`. Antigravity runs them only in a trusted workspace. Until then you have the skills and rules, but no guard.

## Supported tools

| | Rules and skills | Guard | Session memory | Done gate |
| --- | :-: | :-: | :-: | :-: |
| Claude Code | ✓ | asks you | ✓ | ✓ |
| Antigravity | ✓ | asks you | ✓ | ✓ |
| Cursor | ✓ | asks you | ✓ | ✓ |
| Codex | ✓ | blocks | ✓ | ✓ |
| Gemini CLI | ✓ | blocks | ✓ | ✓ |
| Others that read `AGENTS.md` or `.agents/skills` | ✓ | – | by instruction | by instruction |

**Asks you** means you see a prompt and can say yes. Codex and Gemini CLI hooks cannot show one, so the command is blocked and you get a code. To approve it once, run `node .companybraincrew/brain.mjs allow <code>` in your own terminal.

## Commands

Run these in your project as `node .companybraincrew/brain.mjs <command>`.

| Command | What it does |
| --- | --- |
| `verify` | Runs your checks and records the result |
| `prove <test file>` | Checks that a test fails on the old code and passes on the new. Add your own command after `--`. |
| `status` | Shows the handoff notes and whether the current files are verified |
| `doctor` | Tests that the hooks work |
| `scan <path>` | Checks a skill, plugin or MCP config for risks |
| `allow <code>` | Approves one blocked command, once |
| `uninstall` | Removes everything except your notes and your own edits |

## Settings

Edit `.companybraincrew/config.json`:

```json
{
  "checks": [
    { "name": "test", "command": "npm test", "timeoutSec": 600 }
  ],
  "verify": { "gate": true, "ignore": ["docs/state/**", ".companybraincrew/**", "**/*.md"] },
  "guard": { "enabled": true, "allow": ["^rm -rf storage/cache$"], "ask": ["deploy"], "deny": [] }
}
```

- `checks` are found automatically for common Node, Python, Go, Rust, PHP, Flutter and Java projects. If the list is empty, they are looked for each time, so a new project is covered once it has a test command. Correct them if needed. To turn the done gate off, set `gate` to `false`.
- The guard rules are regular expressions, matched against the full command. `allow` can skip a question but never a hard block.

## Skills

`companybraincrew` picks the right one for you:

- **Understand and plan:** `map-codebase`, `explore-idea`, `plan-feature`, `design-ui-motion`
- **Build:** `execute-plan`, `test-first`, `run-parallel-agents`, `debug-root-cause`, `safe-operations`
- **Check and finish:** `review-changes`, `handle-review-feedback`, `verify-before-done`, `finish-branch`, `ship-release`
- **Improve the agent:** `session-handoff`, `review-session`, `write-skill`, `vet-skill-or-mcp`

## Limits

- The guard catches mistakes. It is not a sandbox, and a script can still do harm it cannot see. Keep backups, and do not give agents production credentials.
- `verify` is only as good as your tests. `prove` shows that a test notices the change, not that the change is complete.
- The done gate reminds the agent once for each state of the files. It does not trap it in a loop.
- A clean `scan` does not prove that a skill is safe.

## Claude Code plugin

This repository is also a Claude Code plugin with the skills, the guard and session memory. The done gate needs the project install above. In Claude Code 2.1.275 or newer, run:

```text
/plugin install companybraincrew --marketplace Usamarahim61/companybraincrew
```

## Contact

Questions, support or licensing: Ch Usama Rahim, [usamarahim61@gmail.com](mailto:usamarahim61@gmail.com).

## License

Copyright (c) 2026 Ch Usama Rahim. This version is free to use, including for paid work. You may not resell it, republish it or build a competing product from it. Later versions may be paid. This is not an open-source license. See [LICENSE](LICENSE).

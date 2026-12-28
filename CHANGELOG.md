# Changelog

## 1.1.0

- Added the `prove` command, which checks that a test fails on the old code and passes on the new.
- Added eight skills: `explore-idea`, `execute-plan`, `test-first`, `run-parallel-agents`, `handle-review-feedback`, `finish-branch`, `review-session` and `write-skill`.
- Unfinished plans in `docs/state/PLAN.md` are now shown at the start of each session.

## 1.0.1

- Fixed the done gate staying off in projects that had no test command when CompanyBrainCrew was installed. Common test, lint and build commands are now found when you add them.
- The guard now asks before a single database file, such as `data/app.db`, is deleted.

## 1.0.0

- Added a guard, session memory and a done gate for Claude Code, Codex, Antigravity, Cursor and Gemini CLI.
- Added the `init`, `verify`, `status`, `doctor`, `scan`, `allow` and `uninstall` commands.
- Added ten focused skills. `companybraincrew` now routes between them and replaces `companybraincrew-public`.
- Fixed the MCP example: the git server package did not exist, and the "read-only" filesystem server could write.

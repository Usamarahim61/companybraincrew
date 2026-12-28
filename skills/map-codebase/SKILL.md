---
name: map-codebase
description: Learns an unfamiliar repository and writes a short, accurate AGENTS.md that every coding agent can use. Use when starting in a new project, when an agent keeps ignoring project conventions, or when AGENTS.md or CLAUDE.md is missing, outdated or too long.
license: Proprietary
---

# Map a codebase

## Explore

1. Read the README, the manifests and the CI files. CI shows which commands really matter.
2. Find the entry points, then follow one real request or command from start to finish.
3. Run the install, test and build commands, and record what happened. Do not document a command that you have not run without marking it.
4. Note where the code disagrees with its docs.

## Write AGENTS.md

Include only what an agent would otherwise get wrong:

- Exact commands for setup, one test, all tests, lint and build.
- Where things live, in about ten lines.
- Conventions that a linter does not enforce, with a file to copy as an example.
- Traps: generated files, code that must change together, slow or shared resources.

Leave out general advice, folder listings and anything a tool already enforces. Aim for under 100 lines. Rules get ignored when there are too many, so put detail in `docs/` and link to it.

If a rule must hold every time, make it a test, a lint rule or a hook. Text only makes it likely.

Keep the section between the `companybraincrew` markers; the installer manages it. `CLAUDE.md` needs only the line `@AGENTS.md`.

## Set the checks

Put the real commands in `.companybraincrew/config.json` under `checks`, fast ones first. Then run `node .companybraincrew/brain.mjs doctor`.

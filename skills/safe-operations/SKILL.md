---
name: safe-operations
description: Handles risky actions safely, including deletes, database changes, migrations, infrastructure, force pushes, credentials and production access. Use before any action that is hard to undo or that affects people outside this repository.
license: Proprietary
---

# Safe operations

## Before you act

1. **Name the target.** Which environment, account, database and path? Confirm it with a read-only command. Do not infer it from a variable name.
2. **Name the way back.** Where is the backup, and has anyone restored from it? A backup stored inside the thing you are deleting is not a backup.
3. **Preview.** Use `plan`, `--dry-run`, a `SELECT` with the same `WHERE`, or a list of the files.
4. **Ask,** showing the exact command, what it changes and whether it can be undone. Approval covers that command only, not similar ones later.

## When something blocks you

A denied permission, a failed login or a guard message is a reason to stop. Do not look for another token, another tool or another route to the same result. Do not use credentials you happen to find. Report the block and what you need.

## Databases

- Run changes in a transaction, and check the row count before you commit.
- Make migrations in steps that work with both old and new code: add, backfill, switch, and remove later.
- Never point a test, a seed or a reset at a database until you have confirmed that it is not production.

## Secrets

- Do not print secret files or paste their values into chat, logs, commits or handoff notes. Ask for the variable's name, not its value.
- Give each tool the narrowest token that works, separate for each environment.
- If a secret is exposed, tell the user at once and recommend replacing it. Deleting the file does not remove it from git history.

## The guard

CompanyBrainCrew stops many destructive commands through hooks. It catches mistakes and is not a sandbox, so these steps still apply when it stays silent.

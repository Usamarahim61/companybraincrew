---
name: review-changes
description: Reviews a diff, branch or pull request for real bugs, security holes, missing tests and unrequested changes. Use after writing code, before a commit or merge, and when asked to check or review code, including code written by AI.
license: Proprietary
---

# Review changes

Review what the code does, not what its author says it does. If you wrote it, use a fresh agent or session when you can.

## Order

1. **Request against diff.** Is anything asked for missing? Is anything present that nobody asked for?
2. **Correctness.** Follow one normal case and the likely failures through the code: empty, null, zero, duplicate, out of order, very large, time zones, partial failure.
3. **Callers.** Search for every use of whatever changed: names, types, database columns, API fields, imports, docs.
4. **Security.** Is permission checked on the server for each protected action, and for this user's own records? Is input kept out of SQL, shell, HTML and file paths? Are secrets kept out of code and logs?
5. **Data and concurrency.** Transactions, races, retries that run twice, migrations that lock or lose data.
6. **Tests.** Would they fail if the change were removed? Were any weakened?
7. **AI habits.** Functions or packages that do not exist, invented settings, copies of existing helpers, broad catches that hide errors, comments that do not match the code.

## Findings

Confirm each one by reading the code around it, or by running it. Drop what you cannot support.

```
[blocker | should fix | optional] file:line
What goes wrong, and with which input. The suggested fix.
```

Put the worst first. Leave out style that a formatter handles. If you find nothing, say so and say what you did not check.

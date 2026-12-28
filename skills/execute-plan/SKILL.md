---
name: execute-plan
description: Carries out an approved plan task by task with tests, a review of each task and saved progress, so it can stop and resume in any session or tool. Use when a written plan exists, when work has more than three steps, or when resuming unfinished work.
license: Proprietary
---

# Execute a plan

Progress lives in `docs/state/PLAN.md`, not in the conversation. Every new session is told the next open task.

## Before the first task

1. Read the whole plan against the current code. If a step is wrong, missing or contradicts another, settle that first.
2. Run the project's checks. If they already fail, tell the user, so old failures are not mixed with new ones.
3. Work on a branch, not directly on the main one.

## The plan file

```
Goal:
Must stay true: rules that apply to every task
- [x] 1. Store invoices (src/store.js). Check: npm test
- [ ] 2. Overdue rule (src/overdue.js). Check: due today is not overdue
Notes: decisions and surprises, with the task number
```

A task is the right size when it can be checked alone and reviewed in one sitting.

## For each task

1. **Read** the task and the "must stay true" rules again. Do not rely on memory.
2. **Build** only that task, using `test-first` for logic.
3. **Check** it with the task's own check, then run `node .companybraincrew/brain.mjs verify`.
4. **Review** the diff against the task: is anything missing, or extra? For risky tasks, give the task and the diff to a fresh agent without your reasoning.
5. **Fix** what the review confirms, then check again.
6. **Tick** the box and note any surprise. Commit if the user wants commits.

Tick a box only after its check has passed. Go on to the next task without asking, unless you reach a stop.

## Stop and tell the user when

- the plan is wrong in a way that changes the result, cost or scope
- the same task has failed twice for different reasons
- the next step is hard to undo or affects people outside the project

## At the end

Check the whole goal, not only the parts. Tasks can each pass and still not work together. Run the main user journey from start to finish, use `verify-before-done`, and then `finish-branch`. When the user accepts the work, delete the plan file.

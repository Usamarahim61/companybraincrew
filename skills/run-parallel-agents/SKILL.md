---
name: run-parallel-agents
description: Splits independent work between several agents without conflicts, then checks and combines the results. Use when two or more jobs share no files and need no answers from each other, such as unrelated bugs, separate modules or research questions.
license: Proprietary
---

# Run parallel agents

Parallel work saves time only when the parts are really separate. Each agent also costs tokens and needs checking.

## Should you split?

Split when every answer is yes:

- Can each job be finished without knowing the result of another?
- Do they change different files, including lock files, shared types and migrations?
- Can each result be checked on its own?
- Is each job bigger than the effort of explaining it?

Failures that appeared together often have one cause. Look for it before giving each to its own agent.

## Brief each agent

It cannot see your conversation. Give it:

```
Goal: one result, and why it is needed
Start here: files, error text, commands
Limits: files it may change, what it must not touch
Known: what was already tried or decided
Check: the command that shows it is finished
Report: files changed, check output, doubts, anything not done
```

Do not include a guess as if it were a fact. The agent will tend to confirm it.

## Keep them apart

- Give each agent that edits files its own git worktree and branch.
- Agents that only read can share one folder.
- Use separate ports, databases and temporary folders for tests that run at the same time.
- Let only one agent at a time install packages, change a database schema or touch a shared service.
- Agents must not deploy, publish or message anyone.

## Combine

1. Read each diff. A report is a claim, not evidence.
2. Merge one branch at a time and run `node .companybraincrew/brain.mjs verify` after each, so you know which one broke something.
3. Look for conflicts that git cannot see: two helpers for the same thing, different names, opposite assumptions.
4. Remove a worktree only after its work is merged and it has no uncommitted changes.

## If one fails

Find out what its brief was missing. Improve the brief and try once more, or do the job yourself. Repeating the same brief usually gives the same result.

No subagents in this tool? Use the same briefs one after another in fresh sessions.

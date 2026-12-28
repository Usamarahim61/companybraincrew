---
name: plan-feature
description: Turns a vague or multi-step request into a short plan with scope, steps and success checks before any code is written. Use for new features, integrations, refactors that touch several files, and requests that could be read in more than one way.
license: Proprietary
---

# Plan a feature

Most "almost right" results come from an assumption nobody said out loud.

## Steps

1. **Read first.** Find the code the change touches and one similar feature already in the repository. Name the files.
2. **State the goal** in one sentence, as something the user will be able to do.
3. **Write success checks** that someone else could run. "Fast" is not a check. "The list loads in under one second with 10,000 rows" is.
4. **Set the edges.** List what is out of scope, and what must keep working.
5. **Find the unknowns.** Look up what the code or docs can answer. Ask the user only what they alone can decide, in one message, with your recommendation.
6. **Compare options** only when the choice is costly to reverse. Give two or three, then recommend one.
7. **Order the steps** so each leaves the project working and can be checked. Put the riskiest first.

## Format

```
Goal:
Success checks:
Out of scope:
Assumptions:
Steps: 1. … (files, how to check)
Risks and way back:
```

Keep it to one screen. If the work has more than three steps or may outlast this session, save it to `docs/state/PLAN.md` with one `- [ ]` line per step, and continue with `execute-plan`. Wait for approval if the plan includes a data migration, a new paid service, a public API change or a deletion. Otherwise go ahead.

## While building

If you learn something that breaks the plan, stop and say so. Do not quietly change the goal. If the work grows past the plan, offer the extra as separate work.

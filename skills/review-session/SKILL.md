---
name: review-session
description: Finds out why an agent session went badly and turns the cause into a lasting fix. Use when the user says the agent wasted time, repeated work, ignored instructions, broke something, cost too much or claimed something false.
license: Proprietary
---

# Review a session

The aim is that it does not happen again. Do not defend what was done.

## Collect the facts

1. Ask what the user expected and what they got, if it is not clear.
2. Build a short timeline from evidence: the conversation or log, `git log`, `git diff`, and the last `verify` result. Your memory of the session is not evidence.
3. Mark the **first** point where it went wrong. Later trouble usually follows from it.

Session logs can contain secrets and personal data. Read them locally, quote only what is needed and do not send them anywhere.

## Find the cause

| What you see | Look for |
| --- | --- |
| Built the wrong thing | An assumption that was never stated or checked |
| Ignored a rule | A rule that is buried, vague, or in conflict with another |
| Kept trying fixes | No reliable way to reproduce the problem |
| Said "done" when it was not | Checks that are missing or do not cover the behaviour |
| Forgot earlier decisions | Notes that were not saved before the context filled up |
| Slow or expensive | Whole files read again and again, large outputs, too many agents |
| A skill was not used | A description that does not mention the situation |

Separate what the evidence shows from what you suspect.

## Choose the strongest fix that fits

1. **Make it impossible or automatic:** a test, a lint rule, a guard rule or a check in `.companybraincrew/config.json`.
2. **Make it visible:** a clearer error, a line in the handoff notes.
3. **Write it down:** one specific line in `AGENTS.md`. This is the weakest, so use it only when the others do not fit.

Prefer one fix for the first cause over ten new rules. If a rule was ignored, writing it in capitals will not help. Shorten it, move it or enforce it.

## Report

```
What happened, and what it cost:
First wrong turn, with the evidence:
Cause (confirmed or suspected):
Fix, and how we will know it works:
Still broken or unchecked in the project:
```

Ask before you change shared rules, hooks or settings.

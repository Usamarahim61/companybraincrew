---
name: write-skill
description: Writes or improves an agent skill and tests that it changes what the agent does. Use when the same instructions are given again and again, when a skill is ignored or used at the wrong time, or when a team wants to share a way of working.
license: Proprietary
---

# Write a skill

A skill earns its place when an agent does the task better with it than without it.

## Is a skill the right tool?

- A rule for every task in this project: put it in `AGENTS.md`.
- Something that must never happen: use a hook, a test or a lint rule.
- Exact, repeatable steps: write a script, and let the skill say when to run it.
- Judgement or a method for one kind of task: write a skill.

## Steps

1. **See the failure first.** Give a fresh agent a realistic task without the skill. Write down what it gets wrong. If it does well, you do not need the skill.
2. **Write for those mistakes only.** Leave out what the agent already does correctly.
3. **Test again** with the same task and a fresh agent, then with a different one. Compare the results, not how the skill reads.
4. **Test when it should stay quiet.** Try a similar task where the skill does not apply.
5. **Shorten it.** Remove a section and test again. If nothing changes, leave it out.

Run each test more than once, because results vary.

## The file

`skills/<name>/SKILL.md`, starting with:

```
---
name: check-invoice
description: Checks an invoice for missing or wrong details. Use before an invoice is sent, or when a client questions one.
---
```

- **Name:** lowercase words and hyphens that say what it does. It must match the folder.
- **Description:** what it does, then when to use it, in words a user would really say. The agent decides from this line alone whether to open the file.
- **Body:** under 500 words. Put long reference material in separate files, and say when to read each.

## Writing that works

- Give the action, and the reason if it is not obvious. Agents handle new cases better when they know why.
- Show one good example instead of three rules.
- Say when to stop and when to ask.
- Avoid "always" and "never" unless it is true every time.
- Do not include secrets, client names or paths from one computer.

Before you share it, run `node .companybraincrew/brain.mjs scan <folder>` and check the licence of anything you did not write.

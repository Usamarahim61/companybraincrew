---
name: companybraincrew
description: Runs a product or feature from idea to release with planning, design, build, independent QA, security and handoff. Use for multi-step work such as a new app, feature or integration, or when unsure which CompanyBrainCrew skill fits. Skip it for small edits and questions.
license: Proprietary
---

# CompanyBrainCrew

Pick the smallest path that fits. A one-line fix does not need a plan, a design or a second reviewer.

## Route

| The task | Use |
| --- | --- |
| New or unfamiliar repository | `map-codebase` |
| Unclear or multi-step work | `plan-feature` |
| Anything people will see or click | `design-ui-motion` |
| A bug, crash or failing test | `debug-root-cause` |
| Data, infrastructure, history or deletion | `safe-operations` |
| Finished code | `review-changes`, then `verify-before-done` |
| Going live | `ship-release` |
| Adding a skill, plugin or MCP server | `vet-skill-or-mcp` |
| Stopping, or a long session | `session-handoff` |

## The full path

1. **Plan.** Write the goal, what is out of scope, and how success will be checked. If two readings of the request lead to different work, ask one question. Otherwise choose the sensible default and say which.
2. **Design.** For visible work, settle layout, states and motion before code.
3. **Build.** Work in slices that each run and can be checked. Follow the patterns already in the repository. Prefer what is installed over a new dependency.
4. **Evaluate.** Judge the result against the success checks from step 1, not against how the code looks. For risky work, use a fresh agent or session that has not seen your reasoning.
5. **Ship.** Release only when the user has asked for it, with a tested way back.
6. **Hand off.** Record decisions and next steps in `docs/state/STATE.md`.

## Working with several agents

- Split work only where the parts share no files and need no answers from each other. Otherwise do it in one session.
- Give each agent the goal, the files, the limits and how to check its result. It cannot see your conversation.
- Use a separate git worktree for each agent that edits files.
- Check each result yourself. An agent's report is a claim, not evidence.

## Decisions that last

When a choice would be costly to reverse, write an ADR in `docs/adr/`: the context, two or three options with trade-offs, the decision and its consequences. Skip it for choices that are easy to change.

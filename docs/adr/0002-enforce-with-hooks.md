# ADR 0002: Enforce the critical rules with hooks

- **Status:** Accepted
- **Date:** 2026-12-28

## Context

The first version was instructions only. Agents often read rules and then ignore them, and the costliest failures are false claims of completion and destructive commands.

## Options Considered

1. **Better instructions.** Works everywhere, but guarantees nothing.
2. **A wrapper or proxy around each agent.** Strong control, but heavy to install and tied to each vendor.
3. **Each tool's own hooks calling one shared script.** Real enforcement with little to install, but the formats differ and change.

## Decision

Option 3, with skills and `AGENTS.md` as the fallback for tools without hooks. The runtime is copied into the project so that teammates and cloud agents get it from git.

## Consequences

- Five hook formats to maintain. `doctor` runs each configured hook so that a broken one is noticed.
- Node 18 is required.
- Hooks are a guardrail, not a security boundary, and the documentation must say so.

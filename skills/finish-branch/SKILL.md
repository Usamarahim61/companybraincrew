---
name: finish-branch
description: Closes a finished branch safely by checking it against the latest main branch, then merging, opening a pull request, keeping or discarding it as the user chooses. Use when the work on a branch or worktree is complete.
license: Proprietary
---

# Finish a branch

## Check first

1. **Everything is saved.** `git status` shows nothing you forgot. Look at untracked files too.
2. **You know the target.** Find out which branch this one came from. Do not assume `main`.
3. **It works with the latest target.** Fetch, bring in the target's changes the way this project does it, and run `node .companybraincrew/brain.mjs verify` on the result. Passing before the update proves little.
4. **The diff is only this work.** Read `git diff <target>...HEAD` for secrets, debug code, private notes and unrelated edits.
5. **The history is fit to share.** Follow the project's commit style.

If a check fails, stop and report it. Do not offer a merge of broken work.

## Let the user choose

Skip this if the user has already said what they want. Otherwise, recommend one:

1. **Pull request:** when others review, or CI must pass first.
2. **Merge here:** for solo work that is ready.
3. **Keep the branch:** when it is waiting for something. Write what in the handoff notes.
4. **Discard:** when the work is not wanted.

## Carry it out

- **Pull request.** Push, then describe what changed, why, how it was checked and what was not. Link the issue. Afterwards, check that CI passes.
- **Merge.** Update the target, merge, and run `verify` on the merged result. Push only if the user asked for it.
- **Discard.** Show the commits and uncommitted files that would be lost, and wait for a clear yes to that list.

If the target is protected or a push is refused, tell the user. Do not force it or go around it.

## Clean up

- Delete a branch only after its work is merged or the user has chosen to discard it. `git branch -d` refuses to delete unmerged work. If it refuses, find out why before you use `-D`. A squash merge is a common reason.
- Remove a worktree with `git worktree remove`, from outside it. Leave worktrees that you did not create.
- Keep the branch while its pull request is open.
- Update `docs/state/STATE.md`, and delete the finished `docs/state/PLAN.md`.

Report the final state: the branch, the commit, whether it was pushed, and the CI result.

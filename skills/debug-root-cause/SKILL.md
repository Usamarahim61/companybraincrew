---
name: debug-root-cause
description: Finds the real cause of a bug before changing code. Use for errors, crashes, failing or flaky tests, wrong output, and whenever a first fix did not work.
license: Proprietary
---

# Debug to the root cause

Do not edit code until you can explain the failure.

## Steps

1. **Reproduce it.** Get one command or action that fails every time. If it is flaky, run it in a loop and note how often it fails.
2. **Read the whole error,** including the first one in the log. Later errors are often results of it.
3. **Find what changed:** `git log`, `git diff`, dependency versions, configuration, data. `git bisect` works well when you have a reproducing command.
4. **Follow the bad value back** to where it first goes wrong. The crash site is often not the cause.
5. **Test one idea at a time.** Say what you expect to see if it is true, then look. Remove temporary logging afterwards.
6. **Write a failing test,** fix the cause in the narrowest place, and see the test pass.
7. **Look for the same mistake elsewhere** and report it.

## Stop signs

- Two fixes have failed: undo them, go back to step 1, and list what you now know is not the cause.
- You are about to add a retry, a delay, a null check or a broad catch without knowing why it is needed: that hides the bug.
- The fix works and you cannot say why: it is not finished.

## Report

The cause, the evidence for it, the fix, and how you checked it. If you did not find the cause, say so and give the best remaining lead.

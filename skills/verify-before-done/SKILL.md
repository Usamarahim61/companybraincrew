---
name: verify-before-done
description: Proves that work is really finished by running checks and reporting real output. Use before saying done, fixed, working or passing, before a commit or pull request, and when the user doubts a result.
license: Proprietary
---

# Verify before done

A claim needs evidence from this session, produced after the last edit.

## Steps

1. List what the user asked for. Each item needs its own evidence.
2. Run `node .companybraincrew/brain.mjs verify`. If the project does not have it, run the project's own test, lint and build commands.
3. Exercise the changed behaviour itself: call the endpoint, open the page, run the command. Passing tests show only what the tests cover.
4. For a bug fix, run `node .companybraincrew/brain.mjs prove <test file>` to show that the test fails without the fix and passes with it.
5. Try the inputs most likely to break it: empty, missing, very large, duplicate, no permission, two at once.
6. Read the diff once for leftovers: debug output, commented code, unrelated edits, secrets.

## A pass that proves nothing

- A test that mocks the function it claims to test.
- A test that was skipped, narrowed with `.only`, or had its expected value changed to match the output.
- A check that ran before the last edit, or on other files.
- "0 tests ran", or a command that hides its exit code with `|| true`.

If an existing test is really wrong, say why and let the user see the change.

## Report

Say what was checked, how, and what happened. Then list what was not checked. Use these words exactly:

- **Verified**: you ran it and saw it work.
- **Not verified**: you did not run it. Give the reason and the command the user can run.
- **Failing**: include the relevant output.

"Should work" means not verified.

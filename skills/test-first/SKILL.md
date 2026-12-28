---
name: test-first
description: Builds logic and bug fixes by writing a failing test before the code, then proves that the test really catches the problem. Use for new behaviour, calculations, rules, parsing, permissions and every bug fix. Skip it for styling, copy, configuration and throwaway prototypes.
license: Proprietary
---

# Test first

A test that has never failed has not shown that it can.

## The loop

1. **Pick one behaviour.** Name the test after it: "an invoice due today is not overdue".
2. **Write the test** through the interface that real callers use. State the expected value yourself. Do not copy it from the program's output.
3. **Run it and read the failure.** It should fail because the behaviour is missing. A typo or import error does not count. If it passes, the behaviour already exists or the test is wrong.
4. **Write the least code** that makes it pass.
5. **Run all the tests.**
6. **Tidy up** while everything passes, then take the next behaviour.

## Prove it

Before you commit a fix, run:

`node .companybraincrew/brain.mjs prove tests/overdue.test.js`

It runs the test on the last commit and on your version. It must fail on the first and pass on the second. If the fix is already committed, add `--base <commit before the fix>`. To run one file only, add the command: `-- node --test tests/overdue.test.js`.

## Choose cases that find bugs

- The edges: zero, one, the limit, one past the limit.
- Empty, missing, duplicate and out of order.
- Money rounding, month ends, time zones and daylight saving.
- Two at the same moment.
- What must be refused, not only what must work.

## Keep tests honest

- Replace only what is slow or outside your control, such as a payment service. Do not mock the thing you are testing.
- Check results, not which internal functions were called.
- Control the clock and random values. Do not use sleeps.
- If a test is hard to write, the design may be the problem. Try a smaller function with clear inputs.

## Code already written without a test

Do not throw away working code. Write the test now, then use `prove`, or break the code for a moment to see the test fail. For old code without tests, first write a test that records what it does today, then change it.

If you skip the test, say so and give the reason.

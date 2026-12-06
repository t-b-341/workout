# Task 004: Safari signed-in e2e coverage

## Goal

Run the signed-in e2e tests on the Mobile Safari (iPhone 12 / WebKit) project as well as Mobile Chrome (Pixel 5). Today `e2e/app.spec.ts` skips them on every project but Pixel 5.

## Done when

- [ ] The Pixel-5-only `test.skip` in `e2e/app.spec.ts` is removed
- [ ] Every signed-in test passes on Mobile Safari, or is listed here and in the PR body with its failure message
- [ ] Safari-only failures are fixed in app code (real bug) or in the test (harness issue), and each fix is noted below
- [ ] `npm run check` passes
- [ ] `npm run test:e2e` passes

## Files likely touched

e2e/app.spec.ts, e2e/helpers.ts, possibly src files for Safari-only bugs

## Status

Not started

## Review notes

## Lessons

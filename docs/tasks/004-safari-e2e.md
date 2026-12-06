# Task 004: Safari signed-in e2e coverage

## Goal

Run the signed-in e2e tests on the Mobile Safari (iPhone 12 / WebKit) project as well as Mobile Chrome (Pixel 5). Today `e2e/app.spec.ts` skips them on every project but Pixel 5.

## Done when

- [x] The Pixel-5-only `test.skip` in `e2e/app.spec.ts` is removed
- [x] Every signed-in test passes on Mobile Safari, or is listed here and in the PR body with its failure message
- [x] Safari-only failures are fixed in app code (real bug) or in the test (harness issue), and each fix is noted below
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

e2e/app.spec.ts, e2e/helpers.ts, possibly src files for Safari-only bugs

## Status
Done. 29 of 36 signed-in tests now run and pass on Mobile Safari; 7 fold tests stay Pixel-only until task 005.

## Review notes
Removing the gate (first two Safari runs): run 1 had **8** failures, run 2 had **9**.

- **Settings "Reminders" card (1 test): test fix.** `/settings loads with the bottom nav and shows all four groups` expected the Reminders card. `TrackerReminderCard` hides itself when `typeof Notification === 'undefined'`, which is correct app behaviour. Playwright's WebKit defines `Notification` on `about:blank` but not on any page served from `http://127.0.0.1:3100` (checked on `/login`, a static file and `setContent`). The test now expects the card only when the browser exposes `Notification`. No app change.
- **Fold tests (7 tests): not fixed here, skipped on Mobile Safari with a reason, tracked in task 005.** `keeps the workout in the first viewport…` and `Start workout stays 16px above the fold on Monday…Saturday`. Same layout in both browsers (Start workout bottom ≈ 693px); the iPhone 12 viewport is 664px vs Pixel 5's 727px, so the button is below the fold and fully behind the bottom nav. Not a WebKit bug. While checking, found that on the Pixel 5 the sticky Jump bar is drawn over Start workout, which the current test doesn't detect. Decision (Tristian): split into task 005, which first makes the fold test catch both problems.
- **Flaky Skip-readiness click (harness fix).** `overwhelm trigger stays clear of the session Jump button` [Mobile Safari] failed once locally (run 2; passed run 1), and `logs a set, finishes the session, and keeps Done after reload` [Mobile Safari] was flaky in CI (failed, then passed on retry). Same error in both: `getByRole('button', { name: 'Start workout' })` not found right after clicking Skip readiness check. Probe: clicking Skip before hydration on WebKit dropped the click 2/15 times (Chrome 0/15). Fix: new `skipReadiness(page)` helper in `e2e/helpers.ts` retries the click until the readiness form is gone; all 9 tests that clicked Skip use it. Same early-click probe with the helper: 30/30 pass.
- No app-code changes in this task.
- `docs/upgrades-todo.md` has no Safari/iOS/WebKit item, so nothing was ticked.

## Lessons
- Compare a failing element's position across projects before calling it a browser bug: here the layout was identical and only the viewport differed.
- A fold check that compares against `innerHeight` misses sticky bars and the bottom nav. Check what is actually on top (`elementFromPoint`).
- On WebKit a click that lands before hydration can be dropped. Click-then-assert steps right after `goto` need a retry (`toPass`).
- Playwright's WebKit lacks some APIs on real origins (e.g. `Notification`) that it has on `about:blank`. Probe on a served page, not a blank one.

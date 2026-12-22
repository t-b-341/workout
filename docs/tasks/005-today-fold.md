# Task 005: Keep Start workout visible above the nav and Jump bar

## Goal

On Today, after skipping readiness, the Start workout button should be fully visible and tappable on both e2e phones (Pixel 5 and iPhone 12) without scrolling: not under the bottom nav, not under the sticky "N/M sets · Jump" bar.

## Background (found in task 004)

- **iPhone 12 (Mobile Safari, 390×664 viewport):** Start workout sits at 645–693px. The bottom nav starts at 599px, so the button is fully behind the nav (a tap at its centre hits "History"). The page layout is the same as on the Pixel 5; the viewport is 63px shorter. Screenshot: `005-today-fold/iphone12-safari.png`.
- **Pixel 5 (Mobile Chrome, 393×727 viewport):** the sticky "0/19 sets · Jump" bar is drawn over the spot where Start workout is. The fold tests still pass because they only compare the button's bottom edge with the viewport height, ignoring the nav and the Jump bar. Screenshot: `005-today-fold/pixel5-chrome.png`.
- The 7 fold tests are skipped on Mobile Safari (`FOLD_SKIP_REASON` in `e2e/app.spec.ts`) until this task lands:
  - `keeps the workout in the first viewport and remembers an open tracker`
  - `Start workout stays 16px above the fold on <Monday…Saturday>` (6 tests)

![iPhone 12, Safari](005-today-fold/iphone12-safari.png)
![Pixel 5, Chrome](005-today-fold/pixel5-chrome.png)

## Related

On Safari, taps on Today buttons that land before React hydrates are dropped: the button looks ready but nothing happens. Seen 2/15 in Playwright WebKit; not yet confirmed on a real iPhone — check on Sarah's phone. The e2e tests work around it for "Skip readiness check" with `skipReadiness` in `e2e/helpers.ts`, which retries the click until the readiness form closes; the app itself is unchanged. Found in task 004.

## Steps

1. **Fix the fold test first, before touching layout.** Measure the usable area as the space above the top of the bottom nav *and* the sticky Jump bar (whichever is higher), and also check that `document.elementFromPoint` at the button's centre hits the button. With today's layout this must fail on **both** Mobile Chrome and Mobile Safari. Commit that failing state on the branch only after confirming it fails on both.
2. Then change the Today layout until the stricter test passes on both phones.
3. Remove the Mobile Safari skip (`FOLD_SKIP_REASON`) from the 7 tests.

## Done when

- [ ] The fold check accounts for the bottom nav and the Jump bar, and failed on both phones before any layout change
- [x] Start workout is fully visible and tappable on Pixel 5 and iPhone 12 viewports
- [x] The Mobile Safari skip on the 7 fold tests is removed
- [ ] `npm run check` passes
- [ ] `npm run test:e2e` passes

## Files likely touched

e2e/app.spec.ts, e2e/helpers.ts, Today page components under src/components

## Status

Layout solved by task 006 (phase 4). The stricter fold check and the removed Safari skip landed on the task 007 branch. The stricter check was not run against the old layout first.

## Review notes

## Lessons

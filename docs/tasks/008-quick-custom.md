# Task 008: Quick/Custom sessions

## Goal

Make the one workout length in regular use quick to set up, and hide what isn't used.

- The pull-ups tracker moves from Today to History → Weeks.
- "Coffee" is now called "Quick/Custom". It has a Pull-ups preset and a one-tap "+ Pull-ups" button.
- Each movement takes weight x sets x reps: `315x8x2` is 8 sets of 2 at 315, each logged on its own. Up to 20 sets.
- Settings can hide Top Set and Full. With both hidden, Quick Session opens straight to Quick/Custom.
- Fix: duplicating a lift ("Dup") made both copies share logged sets.

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/quickSession.ts, src/lib/todayPrefs.ts, src/components/QuickSessionView.tsx, PullupTracker.tsx, TodayView.tsx, HistoryView.tsx, SettingsView.tsx, TodayPrescribedPrefCard.tsx, e2e/

## Status

Ready for review

## Review notes

- Saved loadouts still store only the lifts, not the typed weight, sets and reps.
- Typed weights round to loadable plates, as logged sets already did.
- The weekly pull-up total counts only the tracker, not pull-ups logged in a workout.
- The length setting is per device, like the other Today settings.

## Lessons

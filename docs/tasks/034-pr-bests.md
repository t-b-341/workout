# Task 034: Best numbers in History → PRs

## Goal

Tristian wants to see all-time bests, and filter them by exercise, reps and time ("best back squat triple in August?").

## How it works

- PRs opens on **Bests**: the best set at each rep count, grouped by exercise. The old list of record-breaking moments is under **Timeline**.
- Three filters combine: exercise, exact reps, and all time / a year / a month. They live in the address, so Back keeps them.
- Counts completed, non-warm-up sets of exercises measured in reps. Ties keep the first date.
- Bodyweight sets with no added load rank by most reps; assisted pull-ups by least assistance.
- Opening PRs are dated the day they were added, so they count in All time only and show "Opening PR" instead of a date.
- No new data and no migration.

## Approaches

- One list with three filters (picked): the August question needs all three at once.
- Separate screens by reps, time and exercise: can't combine them.
- Filtering the old list: it only holds record-breaking sets, so a month's best is often missing.

## Out of scope

- Custom date ranges, "at least N reps", estimated 1RM.

## Done when

- [x] The best set for any exercise, rep count and month can be found
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/prBests.ts (new), src/lib/openingPrBaseline.ts, src/components/PrBests.tsx (new), src/components/HistoryView.tsx, tests/, e2e/

## Status

Ready for review

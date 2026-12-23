# Task 011: Every exercise in Quick/Custom, grouped by movement family

## Goal

Pick any exercise, including the upright row, in Quick and Custom workouts without a slow scroll.

- The upright row was already in the catalog as "Upright Barbell Row" (`ubr`). The pickers read a hardcoded list that left out 21 of the 55 exercises. The swap list also named two ids that don't exist (`pause_squat`, `deficit_dl`), so paused squat and deficit deadlift never showed.
- Add movement and swap now share one list, read from the exercise table and grouped by family, with buttons that jump to a family. Swap lists the current exercise's family first.
- Timed exercises start at 30 seconds or 20 minutes instead of 1-2, and unweighted ones save no weight.

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/movementFamilies.ts, src/lib/quickSession.ts, src/components/ExercisePickerSheet.tsx, QuickSessionView.tsx, tests/, e2e/quick-session.spec.ts

## Status

Ready for review

## Review notes

- No migration or Dexie version bump: the app rewrites the catalog to each device on every start, and the server has no exercise table.
- Families come from each exercise's `pattern`, with overrides where that is missing or too broad (upright row sits with rows, Olympic lifts split into snatch, clean and jerk). Exercises that train only arm muscles go under Arms.
- Anything that fits nowhere goes under Other, last. The app has no archived or user-created exercises. An old device may still hold the retired Hammer Curls, which will now show.
- Cardio (LISS, Echo Bike) was not in the old list and now is. Logging it also counts toward weekly cardio, as in a program workout.

## Lessons

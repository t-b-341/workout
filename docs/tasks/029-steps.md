# Task 029: Steps replace the on-feet tracker

## Goal

Tristian wants a step counter in place of the on-feet tracker on the Cardio tab.

## How it works

- A **Steps** card on the Cardio tab: pick the day (today to start), type the total, save. A 7-day average covers the days logged.
- The app is a web app and can't read the phone's step count, so the total is typed in. Tristian agreed to that.
- Steps never add cardio minutes. On-feet entries did, so the weekly cardio total no longer includes shifts.
- On feet can't be logged any more. Older entries still show, count toward their own week, and can be edited or deleted.
- Stored as one synced setting per day (`workout:steps:v1:<date>`). No migration.
- The export adds `steps_logs[]` (export schema 39, payload 49).

## Out of scope

- Automatic counting, a step goal, and charts.

## Done when

- [x] A day's total can be saved, changed, cleared and synced
- [x] On feet is gone from the form; older entries are kept
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/steps.ts (new), src/components/StepsCard.tsx (new), src/components/CardioView.tsx, src/components/CardioLogEditSheet.tsx, src/lib/exportLocalDump.ts, src/lib/exportModelSchema.ts, tests/, e2e/

## Status

Ready for review

## Review notes

- Merge task 028 (PR #38) first. This branch builds on it.

## Lessons

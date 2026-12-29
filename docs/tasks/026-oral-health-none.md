# Task 026: "None" in Oral health

## Goal

Tristian wants to record that no oral health was done yesterday, instead of leaving it as Not logged.

## How it works

- A **None** button sits under the four items. It clears any ticks, and the row shows None.
- Tapping None again, or unticking the last item, returns the day to Not logged.
- None is saved as a row with all four items false. No migration, no export change.

## Done when

- [x] None can be saved, undone and replaced by an item
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/components/OralHealthCard.tsx, e2e/checkin.spec.ts, docs/decisions.md

## Status

Ready for review

## Review notes

- Before this task, ticking then unticking an item also left an all-false row, so such older rows in the export may not mean None.

## Lessons

- An aborted Playwright run can leave its server on port 3100. The next run reuses it and can hang with no output; stop it first.

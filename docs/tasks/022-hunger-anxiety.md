# Task 022: Anxiety and hunger in Check in

## Goal

Check in on Today also asks for anxiety and hunger, so both are tracked through the day.

## How it works

- Two 1–5 ratings after Stress: **Anxiety** (Calm to Very anxious) and **Hunger** (Not hungry to Very hungry). Both are required, like the others.
- Train asks them too when it asks the core questions, meaning no complete check-in in the last 4 hours. A check-in saved before this update doesn't count as complete.
- They sync and are in the JSON export. Older check-ins show null there.
- The relationship check-in shows the day's average anxiety beside mood, and 4 or more marks a high-anxiety day in the export.

## Done when

- [x] Both ratings are asked, saved and synced
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/{checkinFlow,types,mood,exportLocalDump,exportModelSchema}.ts, src/components/CheckInSheet.tsx, supabase/migrations/, tests/, e2e/checkin.spec.ts, docs/decisions.md

## Status

Ready for review

## Review notes

- Apply the `20261228024952_checkin_anxiety_hunger.sql` migration before merging. Without it, new check-ins stay on the device and can't upload.

## Lessons

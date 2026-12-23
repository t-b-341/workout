# Task 013: Workout queue in Quick/Custom

## Goal

Set up a workout the way you do for a live session, but queue it instead of starting it. See the queue, start any workout in it, and reorder, edit, delete or clear.

**Design** (approved 2026-12-22, with sync):

- The setup screen gets "Add to queue" next to Start, with an optional name. It saves the exercises, sets, reps and weights as shown.
- The queue sits at the top of Quick Session: Start, Edit, Delete, move up, move down, and Clear.
- Any queued workout can be started. It leaves the queue on Finish, not on Start, because a quick session can't be reopened after leaving it.
- Edit opens the same setup screen, filled in, with "Save changes" in place of Start.
- Delete offers undo. Clear asks first.
- Queued workouts live in their own table (`workout_queue`), so history, progression and trends never see them.

**Approaches considered:** a synced table of its own (picked: plan on a computer, lift from a phone); a queue on one device (no migration, but shows nowhere else); extra fields on saved loadouts (loadouts are reusable and unordered, so it would mix two ideas).

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/workoutQueue.ts, src/lib/types.ts, db.ts, sync.ts, hooks.ts, quickSession.ts, src/components/WorkoutQueueCard.tsx, QuickSessionView.tsx, supabase/migrations/, tests/, e2e/

## Status

Ready for review

## Review notes

- **Before merging:** apply `supabase/migrations/20261223060000_workout_queue.sql`. Until then the queue works on each device but doesn't sync, and Sync diagnostics (on Program) shows errors for `workout_queue`. Queued workouts upload once the table exists.
- A movement with nothing typed is queued at the weight shown then, even if newer sets are logged before it is started.
- Leaving a started workout keeps it queued. Sets already logged in it stay logged, as with any quick session.
- The queue is not in the data export, like saved loadouts.

## Lessons

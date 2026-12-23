# Workout Queue Implementation Plan

**Goal:** Queue workouts from the Quick/Custom setup screen and start them later.

**Architecture:** A synced `workout_queue` table holds one row per workout, with its movements as JSON and a `sortOrder`. `workoutQueue.ts` owns reads and writes, run one at a time so quick taps can't interleave. `QuickSessionView` loads a row into its existing setup state for Edit and Start.

**Tech Stack:** Next.js 16, TypeScript, Dexie, Supabase, Vitest, Playwright. No new packages.

**Spec:** [013-workout-queue.md](013-workout-queue.md)

## Global Constraints

- Add Dexie version 41 and bump `SCHEMA_VERSION`; never edit a released version block.
- The migration is append-only and idempotent. Applying it to the real database needs Tristian's OK.
- Work on `task-013-workout-queue`. Never push to master or merge.

## Review Focus

1. Leaving a started workout without finishing: it is still queued (Task 2, e2e).
2. An untyped movement keeps the weight shown when it was queued, even after newer sets are logged (Task 1).
3. Two quick taps on move: both apply, no lost or duplicated positions (Task 1).
4. Saving an edit after the row was deleted elsewhere: the edit is kept (Task 1).
5. Queued complexes come back as complexes (Task 1).

## Task 1: Storage and logic

Files: `types.ts`, `db.ts`, `sync.ts`, `hooks.ts`, `workoutQueue.ts` (new), migration (new), `tests/workoutQueue.test.ts` (new).

- `QueuedMovement = { liftId, weight, sets, repMin, repMax }`
- `QueuedWorkout = { id, userId?, tier, label, movements, complexId?, sortOrder, updatedAt }`
- `addToQueue(draft)`, `updateQueued(id, draft)`, `moveQueued(id, -1 | 1)`, `removeQueued(id, { undo })`, `clearQueue()`
- `queuedSetup(row)` returns the setup-screen state; `movedRows(rows, id, delta)` returns only the changed rows.

- [x] Tests first, then code: add, edit, reorder, delete, clear, and Review Focus 2-5.

## Task 2: Screens

Files: `WorkoutQueueCard.tsx` (new), `QuickSessionView.tsx`, `quickSession.ts`, `e2e/quick-session.spec.ts`, `e2e/app.spec.ts` (the v40 upgrade test must also drop the new store).

- [x] E2e: queue without logging a session, edit, reorder and reload, delete with undo, clear with confirm, start, leave, start again and finish.
- [x] Record decisions, run `npm run check` and `npm run test:e2e`, open the PR.

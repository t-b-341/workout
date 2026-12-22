# Task 007: One mood answer, and day's notes that sync

Builds on task 006, where Check in became the place to log mood.

## Goal

Nothing else asks for mood, skipped questions stay blank, and day's notes are no longer stuck on one device.

- The relationship check-in reads that day's Check in mood instead of asking for mood and anxiety.
- A skipped connection rating stays blank. It used to save as 3/5.
- Day's notes move from Dexie `meta` to a synced `day_notes` table and join the JSON export.
- History → Weeks shows a mood trend from check-ins.

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/mood.ts, src/lib/relationshipSummary.ts, src/lib/dayNotes.ts, src/lib/dayNotesMigration.ts, src/lib/db.ts, src/lib/sync.ts, export modules, RecoveryView, HistoryView, TodayView, DayNotesCard, supabase/migrations/

## Status

Ready for review

## Review notes

- Merge after task 006. This branch also finishes its phase 5 (e2e) and includes task 008.
- `0063_checkin_fields.sql` is renamed to `20261220183136_checkin_fields.sql`, the version production already recorded. Its SQL is unchanged.
- Anxiety is no longer collected. Older values stay in `relationship_checkins` and still mark high-anxiety days in the export.
- Older relationship moods are left out of the trend: their 5 meant "Elevated", Check in's 5 means "Great".
- Connection ratings of 3 saved before this task can't be told apart from skipped ones, so they are unchanged.

## Lessons

# Task 028: Martial arts classes in Quick Session

## Goal

Tristian will take martial arts classes and wants to log which ones they did: Wrestling, Judo, BJJ, MMA, Muay Thai.

## How it works

- Quick Session has a **Martial arts** option. Pick one or more classes, set minutes (60 to start) and notes for each, choose the date, then log. No timer.
- One row per class in the new `martial_arts_logs` table.
- Classes show on the Cardio tab in their own section, with their own weekly total, Edit and Delete. Earlier weeks open with one tap.
- They don't count as cardio, don't complete a cardio day, and aren't lifting sessions.
- The option can be hidden in Settings, like Top Set and Full.
- The export adds `martial_arts_logs[]` (export schema 38, payload 48). Dexie version 45.

## Approaches

- **Own table (chosen):** every place that adds up cardio stays correct without an exception for classes.
- **A new cardio type:** less code, but each cardio total, nutrition day type and schedule check would need to leave classes out.

## Out of scope

- What was worked on (footwork, guard passing, punching, tactics). Later task; each class is its own row, so it can be added there.
- Replacing the on-feet tracker with steps. Separate task.

## Done when

- [x] Classes can be logged, edited, deleted and synced
- [x] No effect on cardio minutes, cardio days or lifting history
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes
- [ ] Migration applied to production, before merging

## Files likely touched

src/lib/martialArts.ts (new), src/components/MartialArtsLogger.tsx (new), src/components/MartialArtsSection.tsx (new), src/components/QuickSessionView.tsx, src/components/CardioView.tsx, src/lib/{types,db,sync,hooks,todayPrefs,exportLocalDump,exportModelSchema}.ts, supabase/migrations/, tests/, e2e/

## Status

Ready for review; migration not applied yet

## Review notes

- Apply the migration before merging. Until then, classes stay on the device and can't upload.

## Lessons

- `settings-sync.spec.ts` "a setting reaches a fresh device" failed once on Mobile Safari in a full run, then passed 40 repeats and two full runs. It passed 40 repeats on master too. Cause not found.

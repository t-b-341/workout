# Task 017: Bonk Check-in (alcohol tracker) with a patterns card

## Goal

Log desire to drink and any drinks in a few taps from Today, then see how drinking lines up with sleep, mood, energy, work and training. The purpose is spotting patterns, not hitting a target: no streaks, goals or warnings.

## Approaches

- **Own table, `bonk_checkins` (picked).** Copies the caffeine log's wiring. Several entries a day are fine.
- Extra fields on `stress_logs`. Rejected: every row there needs a stress rating, so Bonk entries would skew stress averages and the recovery score.
- Check-in first, patterns card later. Tristian chose to build both together.

## The check-in

A **Bonk Check-in** button on Today opens a sheet.

| Question | Answer | Required |
|---|---|---|
| Desire to drink | 1–5 (1 = none, 5 = very strong) | yes |
| Did you drink? (since your last Bonk Check-in) | No / Yes | yes |
| How many? | whole number, 1 or more; one = one standard drink | if Yes |
| Last drink | time | no; shown if Yes |
| What helped? | waited it out, food, exercise, talked to someone, left | no; shown if No and desire is 3+ |
| What was going on? | stress, social, bored, habit, celebrating, tired (pick any) | no |
| Note | one line | no |

- **Day:** today by default, or yesterday before 5am. A Today / Last night switch changes it.
- **Button placement:** beside Check in and Quick Session, three across; labels wrap to two lines if a narrow screen needs it. Task 016 rejected another stacked row because it pushes Start workout toward the nav on an iPhone 12.
- History lists the entries by day, with edit and delete (existing undo banner).
- Entries sync and are in the JSON export.

## Bonk patterns card (History)

Covers the last 30 days. Pure logic in `src/lib/bonkPatterns.ts`.

- **Drinking day:** any entry for the day says Yes. Drinks are summed.
- **No-drink day:** no Yes, and a No that was logged at 8pm or later, or afterwards for that day. A No at noon says nothing about the evening.
- **Any other day is unknown** and is left out, including days with no entry.
- **Compared:** sleep that night, next-day mood, next-day energy. All come from the following date, because sleep is logged on the morning after. Sleep uses `sleep_logs`, else `sleepHours` on a check-in. Mood and energy are daily averages of check-ins.
- **Minimum data:** each row needs 5 days with a value on both sides. Until then it says how many more are needed.
- **Desire:** average by time of day (morning, afternoon, evening), by "what was going on", work days vs other days, and completed-workout days vs other days. Each group needs 5 entries to show.
- Wording is "tends to go with", never "causes".

## Not included

- Changes to the recovery score, readiness or workout recommendations
- Reminders, goals, streaks, drink type, cost or calories

## Build order

Test first for the logic.

1. `BonkCheckin` type, row builder and day rule, with tests.
2. Migration (timestamp name, idempotent, own-row policies, grants), next Dexie version and `SCHEMA_VERSION`, sync, export, round-trip tests.
3. Sheet and Today button.
4. History list with edit and delete.
5. `bonkPatterns.ts` with tests, then the card.
6. e2e on Pixel 5 and iPhone 12.

**Deploy order:** apply the migration to live Supabase before merging. Ask Tristian first.

## Done when

- [x] A No entry saves with two answers; a Yes also needs a count
- [x] An entry survives a reload and syncs through the e2e stub
- [x] Start workout stays above the nav on iPhone 12 (existing fold test)
- [x] Patterns tests cover: unknown days, the noon No, several entries a day, the 5-day minimum, next-day lookup across a month end
- [x] Recovery score tests unchanged and passing
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/{types,db,sync,hooks,exportLocalDump,exportModelSchema}.ts, src/lib/bonkCheckin.ts (new), src/lib/bonkPatterns.ts (new), src/components/BonkCheckInSheet.tsx (new), src/components/BonkPatternsCard.tsx (new), src/components/{TodayEntryButtons,TodayView,HistoryView}.tsx, supabase/migrations/ (new file), tests/, e2e/, docs/decisions.md

## Status

Ready for review

## Review notes

- `20261225012746_bonk_checkins.sql` was applied to live Supabase on 2026-12-24 (Chicago), before merging. The table, access rules, trigger and realtime were checked there. Syncing from the app to the live table has not been tested; the browser tests use the stub.

## Lessons

# Task 018: One-tap drink counter in Bonk Check-in

## Goal

Log a drink the moment it happens: one tap = one drink, stamped with the time. The Bonk Check-in then fills itself in.

## Approaches

- **Counter at the top of the Bonk sheet (picked).** Two taps from Today, and hard to hit by accident.
- A + 1 drink button on Today. One tap, but easy to hit by accident, and a fourth button in a full row.
- Drinks as `bonk_checkins` rows. Rejected: every row there needs a desire rating, so drinks get their own table, `bonk_drinks`.

## How it works

- **+ 1 drink** saves right away, without answering anything else. Before 5am it counts toward the night before.
- The sheet lists the chosen day's drinks. Each time can be corrected, and each drink removed with undo.
- The check-in fills in Yes, the count and the last drink time from drinks tapped since the last check-in. Any answer can still be changed. Tapping another drink refreshes them.
- **No double counting:** a day's total is the higher of tapped drinks and drinks entered on check-ins.
- A day with a tapped drink is a drinking day, even with no check-in.
- History → Bonk lists tapped drinks by day.
- The patterns card adds drinks per drinking day and the usual (median) first and last drink times, each from 5 days up.
- Drinks sync and are in the JSON export.

## Not included

- Drink type or size, limits, warnings or reminders

**Deploy order:** apply the migration to live Supabase before merging. Ask Tristian first.

## Done when

- [x] A tapped drink is saved without a check-in, and survives a reload
- [x] Tests cover the prefill, no double counting, and drinks after midnight
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/{bonkCheckin,bonkPatterns,types,db,sync,hooks,exportLocalDump,exportModelSchema}.ts, src/components/{BonkCheckInSheet,BonkHistory,BonkPatternsCard}.tsx, src/components/BonkDrinkList.tsx (new), supabase/migrations/ (new file), tests/, e2e/, docs/decisions.md

## Status

Ready for review

## Review notes

- `20261225020020_bonk_drinks.sql` was applied to live Supabase on 2026-12-24 (Chicago), before merging. The table, access rules, trigger and realtime were checked there. Syncing from the app to the live table has not been tested; the browser tests use the stub.

## Lessons

A check-in was stamped when its sheet opened, so drinks tapped while it was open were filled in again next time. It is now stamped on save.

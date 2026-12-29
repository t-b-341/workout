# Task 027: Sleep and wake times on Today

## Goal

Tristian wants to log wake time and an estimated sleep time on Today, on a 12:00–11:59 clock, with a choice of the same day or the previous day for the sleep time.

## How it works

- A **Sleep last night** row sits above Work day. Previous day means PM, Same day means AM. Wake time is always AM.
- Either time can be saved alone. The total shows once both are in. A sleep time at or after the wake time can't be saved.
- Once both are in, Check in and Train use the total and skip the "Sleep last night" slider. Without both, the slider is still asked.
- Stored as one synced setting per wake-up day (`workout:sleeptimes:v1:<date>`). No migration.
- The export adds `sleep_time_logs[]` (export schema 37, payload 47).

## Approaches

- **A. The total replaces the slider (picked by Tristian):** one answer, no disagreement.
- **B. Record only:** hours would be entered twice and could differ.

## Out of scope

- Daily Check-In's Sleep entry and the recovery score. That entry also needs a quality rating.
- Waking at noon or later.

## Done when

- [x] Both times save, reload, clear and sync
- [x] Check in and Train use the total
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/sleepTimes.ts (new), src/components/SleepTimesCard.tsx (new), src/components/TodayView.tsx, src/components/CheckInSheet.tsx, src/lib/checkinFlow.ts, src/lib/exportLocalDump.ts, src/lib/exportModelSchema.ts, tests/, e2e/

## Status

Ready for review

## Review notes

- Skipping the slider also hides Train's interruptions and nap questions, as before when sleep was already logged that day.
- Check-ins and readiness saved before the times are entered or changed keep their old hours. Bonk patterns read sleep from those rows, so they only see the times after a later check-in.

## Lessons

- `globals.css` forces 16px on every button, so a text size class on a button does nothing. Put it on a span inside.

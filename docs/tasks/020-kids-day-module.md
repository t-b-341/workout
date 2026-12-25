# Task 020: Kids day as its own module on Today

## Goal

Move "Kids day today?" out of Check in and into its own card under Work day on Today.

## How it works

- Today → More → Trackers has a **Kids day** card under Work day, with Yes / No. The closed card shows Not set, Yes or No.
- One answer per day. Tap the other to change it, or the same one to clear it.
- Check in and Train no longer ask.
- Saved like Work day: a synced setting per day, `workout:kidsday:v1:<date>`. No database change.
- Kids days logged on earlier check-ins still count, unless the card has its own answer for that day.
- The JSON export gains `kids_day_logs[]`, and `stress_daily_summaries[].kidsDay` uses the same answer.

## Done when

- [x] The card sits under Work day, and Check in doesn't ask
- [x] The answer survives a reload, syncs, can be cleared, and starts fresh the next day
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/{kidsDay (new),checkinFlow,types,exportLocalDump,exportModelSchema}.ts, src/components/{KidsDayCard (new),WorkdayCard,CheckInSheet,TodayView}.tsx, tests/, e2e/, docs/decisions.md

## Status

Ready for review

## Review notes

## Lessons

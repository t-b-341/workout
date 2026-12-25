# Task 021: Ask about yesterday's supplements and oral health; move notes and macro hint to Daily Check-In

## Goal

Supplements and oral health ask about the day before, when the whole day is known. Oral health moves from Daily Check-In to Today. Day's notes and Macro trend hint live on Daily Check-In instead of Today.

## How it works

- **Supplements yesterday** (Today → More → Trackers, and Daily Check-In → Intake) shows and saves yesterday's row, with the date on the card.
- **Oral health yesterday** is under Supplements on Today, works the same way, and is gone from Daily Check-In.
- A row's `date` is still the day it is about, so History, sync and the export keep their meaning. Old rows are untouched.
- **Day's notes** is a row under Mind on Daily Check-In. It is still about today.
- **Macro trend hint** is a row under Intake on Daily Check-In. It replaces the banner there, and can still be dismissed for the day.

## Done when

- [x] Ticking a supplement saves it to yesterday from both screens
- [x] Oral health is on Today only and saves to yesterday
- [x] Notes and macro hint are gone from Today and work on Daily Check-In
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/components/{SupplementsCard,MacroTrendCard (new),OralHealthCard (new),DayNotesCard,TodayView,RecoveryView}.tsx, e2e/, AGENTS.md, docs/decisions.md

## Status

Ready for review

## Review notes

## Lessons

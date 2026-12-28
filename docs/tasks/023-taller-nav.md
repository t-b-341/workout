# Task 023: Taller bottom nav

## Goal

The bottom nav buttons (Today, Daily Check-In, History, Cardio, Program, Wide/Phone) are easier to tap on a phone.

## How it works

- The buttons are 80px tall instead of 64px. Labels are the same size.
- The height is one value, `--nav-height` in `globals.css`. Page padding, the Jump bar, the overwhelm button, the undo banner and the defaults toast are placed from it.

## Done when

- [x] Every nav button is at least 80px tall and the nav never covers the end of a page
- [x] Start workout still fits above the nav without scrolling on both e2e phones
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/app/globals.css, src/components/{AppShell,TodayView,SessionContextDock,DeleteUndoBanner,RecoveryView}.tsx, e2e/app.spec.ts, docs/decisions.md

## Status

Ready for review

## Review notes

## Lessons

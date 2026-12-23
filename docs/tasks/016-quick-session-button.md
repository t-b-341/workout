# Task 016: Quick Session gets its own button on Today

## Goal

Opening the app shows Check in and Quick Session (no emoji) as their own buttons. More holds everything else it held before.

**Design:** the two buttons sit side by side at the top of Today, with Train below. A third stacked button was the alternative; it would push Start workout toward the bottom nav on an iPhone 12. Quick Session shows at the same times as before: hidden once today's workout is started or finished, and on Sunday after check-in.

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/components/TodayEntryButtons.tsx, src/components/TodayView.tsx, e2e/, eslint.config.mjs

## Status

Ready for review

## Review notes

## Lessons

`npm run lint` was also linting build output in `.claude/worktrees/` (724 errors from another branch). It now skips that folder.

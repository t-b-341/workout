# Task 033: Choose History categories

## Goal

Tristian wants to pick which History categories (Sessions, Trends, ...) are displayed, or see them all, like the Daily Check-In switches (task 032).

## How it works

- **Categories** at the top of History opens a switch per category, plus **Show all**, which turns every one back on.
- Everything starts shown. Choices sync across devices (`history:hiddenTabs:v1:<tab>` in `user_settings`, no migration).
- One category always stays: the last one's switch is locked. If two devices together hide them all, Sessions shows.
- Hiding the open category, or opening a link to a hidden one, lands on the first category shown.
- Hiding deletes nothing.

## Approaches

- Same sheet as Daily Check-In, made shared (picked): one pattern to learn and maintain.
- One long page with every category: 17 lists at once, slow and hard to scan on a phone.

## Out of scope

- Reordering categories.

## Done when

- [x] Any category can be hidden and shown, and Show all brings back everything
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/historyTabs.ts (new), src/lib/settingsCarry.ts, src/components/VisibleItemsSheet.tsx (from CheckinItemsSheet.tsx), src/components/HistoryView.tsx, src/components/RecoveryView.tsx, tests/, e2e/

## Status

Ready for review

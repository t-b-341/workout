# Task 032: Hide Daily Check-In items, caffeine on Today

## Goal

Tristian wants to hide or show every Daily Check-In item without changing Today, and wants caffeine on Today instead.

## How it works

- **Edit** at the top of Daily Check-In opens a list of switches, grouped like the page: the score, the recommendations box and all 18 rows.
- Everything starts shown. Choices sync across devices (`checkin:hiddenItems:v1:<item>` in `user_settings`, no migration).
- A group with every item hidden loses its heading. Hiding never deletes logs or changes the score's maths.
- Today never reads this setting, even for supplements and mindfulness, which are on both pages.
- Caffeine is a tracker row on Today after Sleep last night, and is gone from Daily Check-In. Its logs and History tab are unchanged.

## Approaches

- Switches in a sheet on the page (picked): next to what they change.
- Switches in Settings: the existing pattern, but 20 more rows there, away from the page.

## Out of scope

- Reordering items, hiding Today's rows.

## Plan

- [x] e2e tests for both changes, failing first
- [x] Item list and synced setting (`src/lib/checkinItems.ts`)
- [x] Edit sheet, and hiding on the page
- [x] Move the caffeine card to its own file and onto Today

## Done when

- [x] Every item can be hidden and shown, and Today stays the same
- [x] Caffeine is logged on Today only
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/checkinItems.ts (new), src/lib/settingsCarry.ts, src/components/CheckinItemsSheet.tsx (new), src/components/CaffeineCard.tsx (new), src/components/RecoveryView.tsx, src/components/BodyTrackingCards.tsx, src/components/SettingsGearLink.tsx, src/components/TodayView.tsx, e2e/

## Status

Ready for review

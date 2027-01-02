# Task 035: What was worked on in BJJ and Wrestling classes

## Goal

Tristian's gym has Wrestling, Gi BJJ and No-Gi BJJ. They want to tap what a class covered instead of typing it in a box.

## How it works

- **BJJ** asks Gi or No-Gi (required for a new class), then positions. Each picked position offers its own technique types (submissions, sweeps, passes, transitions, escapes, takedowns), so "half guard sweeps" stays apart from "mount submissions".
- **Wrestling** lists techniques in groups: takedowns, ties and setups, defense, mat.
- **Add your own** saves a position or technique as a button on every device (`martial:customBjj:v1:<name>` and `martial:customWrestling:v1:<name>` in `user_settings`). Removing one keeps it on past classes.
- Shown under each class on the Cardio tab, changed with Edit, and exported (schema 40, payload 50).
- Stored on the class as `gi_style` and `worked_on` (a list of `{ name, types }`). Names are stored as shown, so a class still reads right after a button is removed.
- Clearing notes or details in Edit now clears them on the server too. Before, blank fields were skipped on upload.

## Approaches

- Technique types per position (picked): keeps which went with which.
- Two separate lists of positions and types: fewer taps, but loses the pairing.
- A table of techniques: more to sync, and nothing needs it yet.

## Out of scope

- Details for the other classes, and totals of what was worked on.

## Done when

- [x] BJJ and Wrestling details can be logged, edited, cleared and synced
- [x] A technique can be added and removed
- [x] Migration applied to production (version 20270102062444)
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/{martialArts,types,settingsCarry,sync,exportLocalDump,exportModelSchema}.ts, src/lib/customTechniques.ts (new), src/components/WorkedOnFields.tsx (new), src/components/MartialArtsLogger.tsx, src/components/MartialArtsSection.tsx, supabase/migrations/, tests/, e2e/

## Status

Ready for review

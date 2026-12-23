# Task 014: Sync preferences across devices

## Goal

A preference changed on one device shows up on the others, like the logs already do.

**Design:**

- One synced table, `user_settings`, one row per setting: id (the setting key), JSON value, and the time it was edited.
- Lists, per-day records and forms with several fields are stored one row per item, day or field, so two devices changing different ones keep both changes.
- `src/lib/settings.ts` is the only place that reads and writes them.
- **First sync, the phone beats the PC** (Tristian, 2026-12-23). Settings saved before this update are uploaded as read-only rows, `<key>@phone` or `<key>@pc`. Reads take the edited row, then the phone's, then the PC's. It doesn't matter which device syncs first, and no device overwrites another's old settings.
- **After that, the latest edit wins** on any device, including an offline edit that uploads late. A server trigger (`guard_edit`) drops an upload older than what is stored.
- The phone is recognised from the device itself (browser and touch screen size), not the Wide/Phone layout. Tablets count as a PC.

**Approaches considered:** a table of its own (picked); one JSON blob per user (two devices would overwrite each other); deciding first-sync winners on the server when each device uploads (depends on order, and the losing values are gone).

### Inventory

| Data | Where it was | Decision |
|------|--------------|----------|
| Hide prescribed, automatic increases | `meta` | Sync |
| Hidden templates, measurement fields, quick lengths | `meta` | Sync, one row per item |
| Favorite lifts, export program targets | `meta` | Sync, one row per item |
| Hydration, bottle and macro targets; wellness targets | `meta` | Sync, one row per field |
| Mesocycle dates and lengths | `meta` | Sync, one row (the fields only make sense together) |
| Work shift per day | `meta` | Sync, one row per day |
| Overwhelm contacts | `meta` | This device, until Tristian decides (other people's details) |
| Text goals, their checks and prefs (`goals.ts`) | `meta` | Left alone: nothing in the app edits them any more. `user_goals`, already synced, replaced them; the export still reads them |
| Supplements per day | `meta` | Already covered: Dexie v16 moved them to `supplement_logs` |
| Next-block prompt and phase message dismissed | `meta` | This device |
| Sync watermarks, one-time import flags | `meta` | This device |
| Layout mode, open sections, reminder switch and fire times | `localStorage` | This device |
| Today's chosen template, Sunday early start | `localStorage` | This device: they last one day, and the sessions themselves sync |
| Sync error log | `localStorage` | This device |
| Dismissed callouts | `sessionStorage` | This tab |

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/settings.ts, settingsCarry.ts, sync.ts, db.ts, types.ts, the preference modules, exportLocalDump.ts, src/components/, supabase/migrations/, tests/, e2e/

## Status

Ready for review

## Review notes

- The migration was applied to production on 2026-12-23 and recorded as `20261223071731`, so the file uses that name.
- Its rules were checked there in a transaction that was rolled back: a newer edit wins, an older one is dropped, a future date is cut to now, the first carried row stays, and one user can't read or write another's settings. The unit tests only model these rules.
- Settings are pulled first. Last in line, they reached the screen 4–6 seconds after opening the app on Safari.
- If two PCs (or two phones, or Safari and the installed app) have old settings, the first to sync keeps that slot.
- `flushDirty` keeps a queue entry if its row changed again during the upload, for every table.

## Lessons

- A first sync could drop a row you had just saved, or bring back one you had just deleted, because the server's answer was older than the change. Small timing changes in this task made it frequent on Safari. Now a row and its queue entry are saved together, and a full pull leaves alone any row that is queued or was uploaded after it asked the server. This applies to every synced table.

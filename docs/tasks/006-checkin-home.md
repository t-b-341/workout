# Task 006: Check in and Train as the two home entry points

## Goal

Opening the app should lead straight to one of two things: **Check in** (mood) or **Train**. Both buttons sit at the top of Today, above the fold, on Pixel 5 and iPhone 12. Both use the same short set of core questions, so a mood check-in also feeds readiness, and no question is asked twice in a short window.

## Background

- **Current program (set in-app, not part of this task):** an A/B split on Mon–Thu, alternating.
  - A: OHP, Barbell Row, 30 min walk (LISS)
  - B: Back Squat, Deadlift, 30 min walk (LISS)
  - Use U1/U2 for A (Mon/Wed) and L1/L2 for B (Tue/Thu) in the Program editor. The existing template IDs and days already fit, so no schema change is needed for the program.
- **Stress check-ins already exist:** `StressLog` / `stress_logs` is momentary, allows several per day, uses a 1–5 scale (1 = calm), and has `comment`, `kidsDay` and `workDay`. It already feeds the recovery score.
- **Readiness is tied to a session:** `ReadinessLog` requires a `sessionLogId`, so readiness can't be logged without starting a workout. It holds `sleepHours`, `soreness` and `motivation`, which feed `recommendMode()`.
- **Today right now:** `ReadinessForm` is inline, with a "Skip readiness check" button, and about 40 cards and banners below it. Task 005 (Start workout below the fold) is still open.
- **Current versions:** Dexie version 38, `SCHEMA_VERSION = 38`, latest Supabase migration `0062`.

## Decision: extend `stress_logs`, don't add a new table

Turn the existing stress check-in into the general check-in by adding nullable mood, energy, focus, irritability, school load, sleep and tags fields. Why:

- Old stress rows stay valid, and the recovery score keeps working unchanged.
- It's one migration and one sync table, instead of a second table that copies the first.
- The TypeScript type keeps the `StressLog` name for now. Renaming it would touch sync, export and history for no change in behavior. Add a doc comment saying it's the general check-in.

## Questions and scales

Every scale is 1–5. The labels are fixed: don't change them once data exists.

| Field | 1 | 3 | 5 | Notes |
|---|---|---|---|---|
| Mood | Low | Okay | Great | new |
| Energy | Drained | Normal | Charged | new |
| Focus | Scattered | Okay | Locked in | new |
| Irritability | Not at all | Somewhat | Very | new |
| School load | None (0) · Light (1) · Moderate (2) · Heavy (3) | | | new on check-in; 0–3, not 1–5; once per day; also feeds `recommendMode()` school-load note |
| Stress | Calm | Moderate | Very stressed | existing `rating`; keep its meaning |
| Soreness | None | Moderate | Severe | existing; Train only |
| Want to train | Dead | Neutral | Fired up | existing `motivation`; Train only; the UI label changes, the field name stays |

| Tier | Questions | Asked when |
|---|---|---|
| Core | Mood, Energy, Focus, Irritability, Stress | Always on Check in. On Train, only if there's no check-in in the last 4 h |
| Daily | Sleep hours (interruptions and nap fields collapsed under "More"); School load | Each only if no check-in today has it logged yet |
| Training | Soreness, Want to train, Any pain? (yes/no → site, using `injurySites`) | Train only |
| Optional | One-line note, tags | Never required |

**Tags:** school, work, kids, sleep, Sarah. Store them in a `tags text[]` column. The existing `kidsDay` and `workDay` booleans stay: set them from the kids/work tags when saving, so the recovery score is unaffected.

## Flow

- **Check in:** sheet opens with Core (plus Daily if needed) → save. If mood ≤ 2 or stress ≥ 4, show two buttons after saving: "Thought record" (`CbtThoughtRecordSheet`) and "Overwhelm protocol" (`OverwhelmProtocol`). These are offers. Closing the sheet is always one tap.
- **Train:** sheet shows only the missing tiers (Core if stale, Daily if needed) plus Training → show `recommendMode()` result → Start today's template at that mode. "Skip check" stays visible.
  - `recommendMode()` reads sleep from today's check-in when one exists. If one is missing, it uses the value just entered.
  - Pain = yes caps the mode at `light` and adds a note naming the site. This is a starting rule; adjust after real use.
  - Answers from the Core tier on the Train path save as a check-in row too, so the mood trend doesn't skip training days.
- **Home (Today):**
  - Top: two full-width buttons, Check in and Train, with the template name on Train (e.g. "Train · B").
  - Under them: one status line, e.g. `Last check-in 8:10 · mood 3 · energy 2 · B standard`.
  - Everything else currently on Today moves into one collapsed "More" section, in its current order. Nothing gets deleted in this task.

## Phases

Do one phase per PR or commit series. Run `npm run check` after each phase, and stop for review before starting the next.

### Phase 1 — Pure logic, no UI

- New `src/lib/checkinFlow.ts`:
  - `questionsNeeded({ now, mode: 'checkin' | 'train', todaysCheckins }) → { core: boolean, daily: boolean, training: boolean }`
  - `latestSleepToday(todaysCheckins) → number | undefined`
  - `shouldOfferSupport({ mood, stress }) → boolean`
  - Pain cap: either a wrapper around `recommendMode()` or a `painSite` option. Don't change existing outputs when pain is absent.
- Vitest covers: no check-ins today; check-in 3 h ago; check-in 5 h ago; sleep already logged; sleep not yet logged; the support thresholds at their edges; pain capping standard → light and leaving skip as skip; all existing `recommendMode` behavior unchanged.

### Phase 2 — Data

- Supabase migration `20261220183136_checkin_fields.sql`: add `mood smallint`, `energy smallint`, `focus smallint`, `irritability smallint`, `school_load smallint`, `sleep_hours real`, `tags text[]` to `stress_logs`. Mood, energy, focus and irritability get 1–5 check constraints, school load 0–3; all new columns are nullable. Follow the existing migrations' RLS and timestamp patterns.
- Dexie version 39 (no new index unless a query needs one). Bump `SCHEMA_VERSION` to 39.
- Update the `StressLog` type, the sync codec and the JSON export.
- Optional `painSite?: string` on `ReadinessLog`, plus a matching column `pain_site text` on `readiness_logs` in the same migration.
- Tests: a sync codec round-trip with new and old (null-field) rows, and an export that includes the new fields.

### Phase 3 — Check-in sheet

- New `CheckInSheet` component, driven by `questionsNeeded()`. Reuse `ReadinessScale` from `ReadinessForm`; don't copy it.
- Large tap targets: each 1–5 row is five buttons, not a slider.
- Saving writes the `stress_logs` row; on the Train path it also creates the readiness data the session needs.

### Phase 4 — Home layout

- Add the two buttons, the status line and the "More" section to Today. Remove the inline `ReadinessForm` from Today; the Train path replaces it.
- Leave the "Daily Check-In" tab (`/recovery`) as the place to see check-in history in detail.
- This phase should also resolve task 005: confirm Start workout and both buttons are above the nav and the Jump bar.

### Phase 5 — e2e

- Pixel 5 and iPhone 12:
  - Check in → save → status line updates.
  - Train with a fresh check-in → only the Training questions appear.
  - Train with no check-in → all tiers appear → session starts.
  - Mood 2 → support buttons appear and close in one tap.
  - Both home buttons pass the stricter fold check from task 005.
- Update the `skipReadiness` helper in `e2e/helpers.ts` to match the new flow.

## Done when

- [ ] Phase 1: `checkinFlow.ts` plus tests; existing `recommendMode` tests unchanged and passing
- [ ] Phase 2: migration, Dexie v39, `SCHEMA_VERSION` 39, sync and export updated, round-trip tests pass
- [ ] Phase 3: `CheckInSheet` asks only the tiers `questionsNeeded()` returns
- [ ] Phase 4: Today opens with Check in and Train at the top; the rest is under "More"; nothing removed
- [x] Phase 5: e2e passes on Pixel 5 and iPhone 12 (done on the task 007 branch)
- [ ] Old stress rows still show in History and still count in the recovery score
- [ ] `npm run check` passes
- [ ] `npm run test:e2e` passes

## Out of scope

- Changing the program itself (do that in the Program editor)
- Deleting any existing card, tracker or log type
- Trend charts for mood and energy (later task, once about 2 weeks of data exist)
- Renaming `StressLog` / `stress_logs`

## Files likely touched

src/lib/checkinFlow.ts (new), src/lib/recommendMode.ts, src/lib/types.ts, src/lib/db.ts, src/lib/sync.ts, src/lib/syncCodec.ts, export modules under src/lib, supabase/migrations/20261220183136_checkin_fields.sql (new), src/components/CheckInSheet.tsx (new), src/components/ReadinessForm.tsx, src/components/TodayView.tsx, e2e/app.spec.ts, e2e/helpers.ts, tests/

## Status

Not started

## Review notes

- Phase 2 deploy order: apply migration `20261220183136_checkin_fields.sql` on Supabase before deploying the build that writes mood/energy/sleep/tags/painSite. Otherwise pushes of new check-in rows fail on missing columns (guess; not tested against live Supabase).

## Lessons

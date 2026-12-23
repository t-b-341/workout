# Road Ahead Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show where each lift could go, based on stronger days, and stop the app raising weights on its own.

**Architecture:** A pure function turns the lift's existing history points into dots, a trend and a range. A new card on the lift page draws it as SVG. Separately, a per-device setting (off by default) gates the three places that raise weights.

**Tech Stack:** Next.js 16, TypeScript, Tailwind v4, Dexie, Vitest, Playwright. No new packages.

**Spec:** [010-road-ahead.md](010-road-ahead.md)

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.
- No new packages, database migration, Dexie version or sync change.
- Never show: "declining", "behind", deadlines, streaks, missed days, weekly targets, or an "out of" number.
- Weights in card text are rounded to 5 lb.
- The projection never changes a prescription. `decideProgression` and `mesoTransitionWeight` stay as they are.
- Work on `task-010-road-ahead`. Never push to master, merge or force-push.
- "Checks" below means lint, typecheck and unit tests, run at the same time: `npm run lint & npm run typecheck & npm test & wait`. Confirm each one passed.

## Review Focus

1. A lone easy day in a kids week: the line must not drop (Task 1).
2. Two workouts for one lift on the same day: one dot and one counted day (Task 1).
3. Two strong days a day or two apart in neighboring stretches: no wild slope (Task 1).
4. Coming back after more than 12 weeks away: the friendly "few more weeks" message, not a crash or blank card (Tasks 1 and 3).
5. Opening the page before settings load, or finishing right after changing the switch: the stored setting wins (Task 2).

## Files

| File | Responsibility |
|---|---|
| `src/lib/roadAhead.ts` (new) | All projection math and card wording |
| `src/components/RoadAheadCard.tsx` (new) | Chart and horizon buttons |
| `src/components/LiftDetailView.tsx` | Places the card, picks the goal |
| `src/lib/todayPrefs.ts` | The stored setting |
| `TodayView`, `SessionRecapSheet`, `sessionRecap.ts`, `importCompletedSession.ts`, `MesoBoundaryPromptCard`, `exportRoutineMarkdown.ts`, `ProgramEditor` | Obey the setting |

---

### Task 1: Projection math and wording

**Files:** Create `src/lib/roadAhead.ts`, `tests/roadAhead.test.ts`

**Interfaces**

- Consumes: `LiftSessionPoint` from `stats.ts` (`date`, `best1RM`); `daysBetweenIso`, `addDaysIso`, `fmtDate` from `time.ts`; `Lift`, `UserGoal` from `types.ts`.
- Produces:

```ts
export type Horizon = 4 | 12 | 26; // weeks
export type RoadDot = { date: string; e1rm: number; strong: boolean };
export type RoadPoint = { date: string; week: number; low: number; mid: number; high: number };
export type RoadAhead = {
  today: string;
  status: 'rising' | 'steady' | 'learning';
  dots: RoadDot[];        // last 84 days, oldest first
  daysLast6Weeks: number;
  level: number | null;   // null only when learning
  future: RoadPoint[];    // weeks 0..26; empty when learning
};
export function hasRoadAhead(lift: Lift): boolean;
export function buildRoadAhead(points: Pick<LiftSessionPoint, 'date' | 'best1RM'>[], today: string): RoadAhead | null;
export function roadAheadSummary(road: RoadAhead, liftName: string, horizon: Horizon): string;
export function daysLine(road: RoadAhead, liftName: string): string | null; // null at zero
export function goalTargetFor(liftId: string, goals: UserGoal[]): number | null;
export function goalWindowText(road: RoadAhead, target: number): string | null;
```

**Rules the signatures don't settle**

- Ignore points after `today` or with `best1RM <= 0`. Merge same-date points, keeping the higher max. No points left: return `null`.
- Stretch = `floor(daysAgo / 14)`, for 0–83 days ago. A stretch's best day (latest on a tie) is strong if it is at least 90% of the second-highest stretch best (changed in review; it was the highest earlier strong day).
- Weekly slopes come from every pair of strong days at least 7 days apart. Fewer than 3 strong days, or no such pair: `learning`.
- `mid` slope = median. `low` = min(25th percentile, 0.75 × mid), at least 0. `high` = max(75th percentile, 1.25 × mid). Percentiles interpolate linearly.
- `steady` when the median slope is at most 0.1% of the median strong day per week. Its level is that median, with `low`/`high` at ±2.5% and `mid` flat in every week.
- `rising` level = median over strong days of (max + slope × weeks from that day to the last strong day). Cap all three slopes at 1% of the level.
- Gain after `t` weeks = `slope × (12 / ln 2) × (1 − 2^(−t/12))`.
- `daysLast6Weeks` counts dates 0–41 days ago.
- `hasRoadAhead`: `repUnit === 'reps'`, `loadUnit !== 'none'`, and equipment is not cardio or time.
- `goalTargetFor`: highest `targetValue` among active, unachieved `1rm` goals for the lift. Always `null` for `p1_assisted` and `p1_bw`, whose goals aren't in total weight moved.
- `goalWindowText`: earliest week `high` reaches the target, latest week `low` does. `null` if not rising, the target is at or below the level, or `high` never gets there.
- In a month, days 1–10 are "early", 11–20 "mid-" and the rest "late".

**Exact wording**

| Case | Text |
|---|---|
| Rising | `Could be around 415–425 by early February` (one number if both round the same) |
| Steady | `Holding steady around 410` |
| Learning | `A few more weeks of Deadlift and the road ahead appears here` |
| Days | `9 Deadlift days in the last 6 weeks` / `1 Deadlift day in the last 6 weeks` |
| Goal, two months | `410 could land between December and January` |
| Goal, same month | `410 could land in December` |
| Goal, only `high` reaches it | `450 could land as early as March` |

- [x] **Step 1: Write the failing tests.** Use these fixtures:

```ts
const TODAY = '2026-11-09';
const at = (daysAgo: number, best1RM: number) => ({ date: addDaysIso(TODAY, -daysAgo), best1RM });
const RISING = [at(70, 375), at(56, 380), at(42, 385), at(28, 390), at(14, 395), at(0, 400)];
const without28 = RISING.filter((p) => p.best1RM !== 390);
```

| Test | Assertion |
|---|---|
| rising trend | `status` `'rising'`; `level` ≈ 400; `future[12]` ≈ low 416.2, mid 421.6, high 427.1; summary at 12 is `Could be around 415–425 by early February` |
| easy day beside a strong one | adding `at(30, 300)` leaves `level` and `future` equal; its dot has `strong: false` |
| lone easy day | `[...without28, at(28, 300)]` gives the same `level` and `future` as `without28` |
| two-week gap | `without28` still has `future[12].mid` ≈ 421.6 |
| gains taper | `future[26].mid - future[12].mid` is less than `future[12].mid - future[0].mid` |
| falling trend | 420, 415, 410, 405, 400, 395 on the same days: `'steady'`, `Holding steady around 410`, every `mid` equal |
| too little history | two strong stretches: `'learning'`, `future` is `[]`, exact learning text |
| long layoff | only `at(100, 400)`: `'learning'`, `dots` is `[]`, `daysLast6Weeks` 0 |
| nothing usable | `[]` and `[at(-1, 400)]` both give `null` |
| same day twice | `at(0, 350)` added to `RISING`: 6 dots, `daysLast6Weeks` 3 |
| strong days a day apart | `[at(28, 398), at(14, 398), at(13, 400)]`: `'rising'`, and `future[12].mid - level` is under 5 (counting the one-day pair would make it about 8) |
| capped climb | the `RISING` days with maxes 300, 320, 340, 360, 380, 400: `future[12].high` at most `level * 1.09` |
| goal window | target 410: `410 could land in December`; 400: `null`; 600: `null` |
| goal choice | picks the active 1RM goal; ignores achieved, inactive, `reps`, `working_set`, other lifts, `p1_bw` |
| which lifts | true for `dl` and `p1_bw`; false for `planks`, `ab_rollouts`, `liss` |

- [x] **Step 2:** `npx vitest run tests/roadAhead.test.ts`. Expected: FAIL, module not found.
- [x] **Step 3:** Implement `src/lib/roadAhead.ts` to the rules above.
- [x] **Step 4:** Run it again. Expected: PASS.
- [x] **Step 5:** Commit: `Add road ahead projection (task 010)`

---

### Task 2: "Raise weights automatically" setting, off by default

**Files:** Modify the files listed for the setting above, plus `src/components/TodayPrescribedPrefCard.tsx` and `SettingsView.tsx`. Test: `tests/exportRoutineMarkdown.test.ts`, `e2e/auto-raise.spec.ts` (new), `e2e/helpers.ts`

**Interfaces**

- Produces in `todayPrefs.ts` (meta key `progression:autoRaise:v1`, only `true` means on):

```ts
export async function getAutoRaise(): Promise<boolean>;
export async function setAutoRaise(value: boolean): Promise<void>;
export function useAutoRaise(): boolean | undefined; // undefined while loading
```

- `buildSessionRecapPayload` takes `autoRaise: boolean`; `SessionRecapPayload` and `SessionRecapSheet` props carry it.
- `exportRoutineMarkdown`'s options gain `autoRaise?: boolean`.
- Produces in `e2e/helpers.ts`, both on the signed-in Dexie database: `prescriptionWeight(page, id): Promise<number>` and `putMeta(page, key, value): Promise<void>`.

- [x] **Step 1: Write the failing tests.**

Unit: with `autoRaise: false` the export contains `Automatic increases are off. Weights change only when edited.` and not `Double progression`; with `true` it is unchanged.

E2E, fixed clock, signed in:

| Test | Assertion |
|---|---|
| off: finishing | Log every U1 Push Press set at 6 reps and finish: `U1-pp` stays 145; no "advanced" or "Re-run progression" text; recap has no Progression heading |
| on: finishing | Turn the switch on in Settings, do the same: `U1-pp` becomes 150; "1 advanced" shows |
| off / on: importing | `window.__workoutDev.importCompletedSession({ durationMin: 30, lifts: [{ liftId: 'pp', weight: 145, reps: 6 }] })`: 145 when off, 150 when on; the session has `completedAt` both times |
| off / on: block prompt | `seedHistoryWeeks(5)` and `putMeta('mesocycle:config', { startDate: '2026-10-05', accumulation: 4, deload: 1 })`: on `/program`, "Apply starting weights" is absent when off, visible when on; "Apply suggestion" shows both times |

- [x] **Step 2:** Run `npx vitest run tests/exportRoutineMarkdown.test.ts` and `npx playwright test e2e/auto-raise.spec.ts --project="Mobile Chrome"`. Expected: the "off" cases fail.
- [x] **Step 3: Add the setting and its switch.** New `AutoRaiseCard` in `TodayPrescribedPrefCard.tsx`, placed after `TodayPrescribedPrefCard` in Settings, same toggle style. Title `Raise weights automatically`. Text: `When on, hitting all your reps on a planned day raises that lift next time. Off means weights change only when you edit them. This device only.` Labels: `Turn on automatic increases` / `Turn off automatic increases`.
- [x] **Step 4: Obey it.**
  - `TodayView` finish: `await getAutoRaise()` inside `finish()`, not the hook. When off, skip the `decideProgression` loop.
  - When off, hide the counts, and hide the finish button once the session is complete (it would only say "Re-run progression"). The banner then reads `You can still edit sets below.`
  - Recap: when off, hide the whole Progression section, including on replay, and pass `omitProgression: true`.
  - Import: skip only the progression loop; the session must still be finalized.
  - Block prompt: when not on, build no transitions, which hides the starting-weights section.
  - Export: `ProgramEditor` passes `await getAutoRaise()`.
- [x] **Step 5:** Run Step 2's commands again, then the checks. Expected: PASS.
- [x] **Step 6:** Commit: `Make automatic weight increases optional, off by default (task 010)`

---

### Task 3: Road ahead card

**Files:** Create `src/components/RoadAheadCard.tsx`, `e2e/road-ahead.spec.ts`. Modify `LiftDetailView.tsx`

**Interfaces**

- Consumes: everything from Task 1; `useActiveUserGoals` from `hooks.ts`.
- Produces: `RoadAheadCard({ road, liftName, goalTarget }: { road: RoadAhead; liftName: string; goalTarget: number | null })`

- [x] **Step 1: Write the failing e2e tests** on `/lifts/bp`, fixed clock, signed in:

| Test | Assertion |
|---|---|
| rising | `seedHistoryWeeks(10)`: heading `Road ahead`; text matches `/Could be around .* by /`; `12 wk` pressed; clicking `6 mo` presses it and changes the summary; no horizontal overflow; no page errors |
| learning | `seedHistoryWeeks(2)`: `A few more weeks of Bench Press and the road ahead appears here` |
| no history | no seed: `Road ahead` is absent |
| wording | on the rising page, none of `declining`, `behind`, `streak`, `missed` appear in the card |

- [x] **Step 2:** `npx playwright test e2e/road-ahead.spec.ts --project="Mobile Chrome"`. Expected: FAIL.
- [x] **Step 3: Build the card.** Load the `dataviz` skill first.
  - `<section aria-labelledby>` with an `h2`, and buttons `4 wk`, `12 wk`, `6 mo` using `aria-pressed`; 12 selected at first. Tap targets at least 40px high.
  - SVG `viewBox="0 0 320 200"`, `width="100%"`, `role="img"`, `aria-label` = summary, then goal text if any.
  - X is real time, from 84 days ago to the horizon. Y fits dots, visible range and goal, with 5% padding.
  - Solid amber dots joined by a line; hollow gray dots, unjoined. A faint vertical line at today. Shaded amber band, dashed mid line starting at the last strong dot. Goal as a thin green dashed line labeled with its weight.
  - Three date labels: start, `today`, end.
  - Below: summary, goal text, `daysLine`, a legend (`stronger days`, `easier days`, `where you could be`), and `Estimated max, in lb.`
  - Learning: show the dots if there are any, with no future area, band or horizon buttons.
- [x] **Step 4: Place it** above "Active prescriptions" in `LiftDetailView`, only when `hasRoadAhead(lift)` and `buildRoadAhead(points, todayIso())` isn't null. Build it in a `useMemo` before the early returns.
- [x] **Step 5:** Run Step 2's command again. Expected: PASS. Then look at the card at phone width for rising, steady and learning, and fix anything cramped or overlapping.
- [x] **Step 6:** Commit: `Add road ahead card to lift pages (task 010)`

---

### Task 4: Finish and open the PR

- [x] **Step 1:** Update `docs/data-vs-training-automation.md` (increases are now opt-in). Append to `docs/decisions.md`: automatic increases off by default, because fixed sets with daily choice suit him better; the projection follows stronger days, so easy days and gaps don't count against him. Fill in the task file's checkboxes, Status and Review notes.
- [x] **Step 2:** Run the checks, then `npm run test:e2e` (both phone browsers run in parallel). Expected: all pass.
- [x] **Step 3:** Commit, push `task-010-road-ahead`, and open a PR against master with a link to the task file, what changed, and the check results. Report the URL.

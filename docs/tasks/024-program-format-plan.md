# Program Format Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Tristian choose a standard week, an A/B/C rotation or an upper/lower + cardio week in Program, and have Today and Schedule follow it.

**Architecture:** Pure functions in `programFormat.ts` decide what a date calls for. The choice is stored as one synced setting per change date, so past days keep their own format. Today, Daily Check-In and Program share one hook for the suggested workout.

**Tech Stack:** Next.js 16, TypeScript, Tailwind v4, Dexie, Vitest, Playwright. No new packages.

**Spec:** [024-program-format.md](024-program-format.md)

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.
- No new packages, database migration or Dexie version.
- Standard week is the default. Its Today suggestion stays exactly as `defaultTemplateForLocalDate` gives it.
- Never change prescriptions, session logs or set logs when the format changes.
- Never delete a `user_settings` row.
- Work on `task-024-program-format` in `/home/personalcompute/workout-task-024`. Never push to master, merge or force-push.

## Review Focus

1. Finishing A must not flip Today to B the same day (Task 1).
2. Today was opened before the format changed: the old suggestion must not stick (Task 2).
3. Hiding every workout in the loop, or the one that is next: no crash or blank Today (Task 1).
4. Switching midweek: earlier days this week aren't marked missed under the new format (Task 3).
5. Two quick taps while reordering: both apply (Task 2).

## Files

| File | Responsibility |
|---|---|
| `src/lib/programFormat.ts` (new) | Types, defaults, parsing, rotation and day rules. Pure |
| `src/lib/programFormatStore.ts` (new) | Read, write and hooks |
| `src/lib/programSchedule.ts` (new) | Schedule rows, moved out of `ProgramEditor.tsx`. Pure |
| `src/components/ProgramFormatCard.tsx` (new) | The picker and its editors |
| `src/components/OffDayCard.tsx` (new) | Cardio and rest days on Today |
| `ProgramEditor.tsx`, `ScheduleWorkoutSheet.tsx`, `TodayView.tsx`, `hooks.ts`, `todayPlanPreference.ts` | Use the above |

---

### Task 1: Format rules

**Files:** Create `src/lib/programFormat.ts`, `tests/programFormat.test.ts`

**Interfaces**

- Consumes: `SessionLog`, `SessionTemplate`, `TemplateId` from `types.ts`; `defaultTemplateForLocalDate` from `seed.ts`.
- Produces:

```ts
export type WorkoutId = Exclude<TemplateId, 'QUICK'>;
export type DaySlot = WorkoutId | 'cardio' | 'rest';
export type ProgramFormat = {
  format: 'standard' | 'rotation' | 'cardioWeek';
  rotation: WorkoutId[];
  week: DaySlot[]; // Monday first, always 7
};
export type FormatChange = { from: string; value: ProgramFormat }; // from: YYYY-MM-DD
export type DaySuggestion =
  | { kind: 'workout'; templateId: WorkoutId }
  | { kind: 'cardio' | 'rest'; nextWorkout: WorkoutId | null };
export const DEFAULT_PROGRAM_FORMAT: ProgramFormat;
export function parseProgramFormat(value: unknown): ProgramFormat;
export function formatOn(changes: FormatChange[], date: string): ProgramFormat;
export function visibleRotation(rotation: WorkoutId[], hidden: readonly string[]): WorkoutId[];
export function rotationState(loop: WorkoutId[], sessions: SessionLog[]):
  { next: WorkoutId; last: { templateId: WorkoutId; date: string } | null };
export function slotOn(format: ProgramFormat, date: string, hidden: readonly string[]): DaySlot;
export function suggestForDate(input: {
  format: ProgramFormat; templates: SessionTemplate[]; hidden: readonly string[];
  sessions: SessionLog[]; date: string;
}): DaySuggestion;
export function rotationLetter(index: number): string; // 0 -> 'A'
export function workoutName(template: SessionTemplate, format: ProgramFormat): string;
```

Rules the tests don't fully show:

- `parseProgramFormat` falls back field by field to the default, and drops unknown ids and duplicates from `rotation`. An empty `rotation`, or a `week` that isn't 7 valid slots, uses the default.
- `visibleRotation` returns the whole loop when hiding would empty it.
- "Finished" means `completedAt` is set and `sessionStatus` isn't `'skipped'`. The latest is by `date`, then `completedAt`.
- In `suggestForDate`, a non-standard format first returns the latest non-Quick workout with `startedAt` or `completedAt` on `date`.
- `nextWorkout` searches the following 7 days of the week pattern.
- `slotOn` is only called for `cardioWeek`.

- [ ] **Step 1: Write failing tests** with these cases (loop is `['U1','L1','U2']` unless stated):

| Test | Expect |
|---|---|
| no sessions | next `U1`, last `null` |
| finished U1 on Mon | next `L1`, last `{ templateId: 'U1', date: Mon }` |
| finished U1, then 12 days off | next `L1` |
| finished U2 (end of the loop) | next `U1` |
| finished U1, then a QUICK, an S1, a started-only L1 and a skipped L1 | next `L1` |
| finished U1, then U2 out of order | next `U1` |
| `suggestForDate` the day U1 was finished | `U1` |
| `suggestForDate` the day after | `L1` |
| L1 is next but hidden | `U2` |
| all three hidden | next `U1`, no throw |
| cardioWeek on Wed 2026-11-11 | `{ kind: 'cardio', nextWorkout: 'U2' }` |
| cardioWeek on Sun 2026-11-15 | `{ kind: 'rest', nextWorkout: 'U1' }` |
| cardioWeek Mon with U1 hidden | `{ kind: 'rest', nextWorkout: 'L1' }` |
| cardioWeek with every day rest | `{ kind: 'rest', nextWorkout: null }` |
| cardioWeek Wed with L1 started that day | `{ kind: 'workout', templateId: 'L1' }` |
| standard, all 7 days of that week | same id as `defaultTemplateForLocalDate` |
| `formatOn` with changes from 11-04 and 11-11 | 11-03 default, 11-10 first, 11-11 second |
| `parseProgramFormat` of `undefined`, `'x'`, `{ rotation: ['U1','U1','ZZ'] }` | default, default, rotation `['U1']` |
| `workoutName` of U1 | standard `'Monday — Upper (Full)'`, rotation `'Upper (Full)'` |

- [ ] **Step 2:** Run `npx vitest run tests/programFormat.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `programFormat.ts`.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Commit "Add program format rules".

### Task 2: Saving the choice, and the picker

**Files:** Create `src/lib/programFormatStore.ts`, `src/components/ProgramFormatCard.tsx`, `e2e/program-format.spec.ts`, `tests/programFormatStore.test.ts`. Modify `src/lib/todayPlanPreference.ts`, `src/components/ProgramEditor.tsx`.

**Interfaces**

- Consumes: Task 1; `loadSettingGroup`, `putSettingItems` from `settings.ts`.
- Produces:

```ts
export const PROGRAM_FORMAT_KEY = 'program:format:v1';
export function changesFromGroup(group: SettingGroup): FormatChange[]; // oldest date first
export function useFormatChanges(): FormatChange[] | undefined; // undefined while loading
export function updateProgramFormat(change: (f: ProgramFormat) => ProgramFormat): Promise<void>;
// todayPlanPreference.ts
export function clearTodayPlanPreference(): void;
```

- Each change is stored under `program:format:v1:<today>` as the whole `ProgramFormat`. Later changes the same day replace it.
- `updateProgramFormat` calls run one at a time, as in `workoutQueue.ts`, and each reads the stored value first.
- It then clears today's saved pick, unless that pick's workout has been started today.

**Card:** `<section aria-label="Current format">`, directly above `<Schedule>` in `ProgramEditor.tsx`. It has a radio group:

- "Standard week": "Each workout has its own day"
- "A/B/C rotation": "Next: B (L1) · last: A, Mon". With no history: "Next: A (U1)"
- "Upper/lower + cardio": "4 lifting days, 2 cardio days", counted from the week

"Edit order" shows for the rotation: each workout in the loop has "Move U1 up", "Move U1 down" and "Remove U1" buttons, and the others have "Add S1". The last one can't be removed. "Edit days" shows for the cardio week: seven selects labelled Monday to Sunday, with the workouts, Cardio and Rest.

- [ ] **Step 1: Write failing unit tests:** `changesFromGroup` sorts by date, whatever the edit order, and ignores items that aren't dates. Two `updateProgramFormat` calls without awaiting the first both apply (mock `settings.ts` with an in-memory map).
- [ ] **Step 2: Write failing e2e tests** (clock at `FIXED_NOW`, Monday):
  - Choose A/B/C rotation. "Next: A (U1)" shows and survives a reload. `serverSettings` has `program:format:v1:2026-11-09` with `format: 'rotation'`.
  - Edit the order: move L1 up and remove U3. "Next: A (L1)" shows. No horizontal overflow, no page errors.
- [ ] **Step 3:** Run `npx vitest run tests/programFormatStore.test.ts` and `npx playwright test e2e/program-format.spec.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement the store and card, and mount the card.
- [ ] **Step 5:** Run both again. Expected: PASS.
- [ ] **Step 6:** Commit "Add the Current format picker".

### Task 3: Schedule follows the format

**Files:** Create `src/lib/programSchedule.ts`, `tests/programSchedule.test.ts`. Modify `ProgramEditor.tsx`, `ScheduleWorkoutSheet.tsx`, `e2e/program-format.spec.ts`.

**Interfaces**

- Consumes: Task 1, `useFormatChanges`, `useAllCardio`, `useDisabledTemplateIds`.
- Produces:

```ts
export type ScheduleStatus = 'completed' | 'today' | 'upcoming' | 'missed' | 'partial' | 'skipped';
export type ScheduleRow = { date: string; status: ScheduleStatus; sessionId?: string } &
  ({ kind: 'workout'; template: SessionTemplate } | { kind: 'cardio' });
export function buildSchedule(input: {
  templates: SessionTemplate[]; sessions: SessionLog[]; sets: SetLog[]; cardio: CardioLog[];
  changes: FormatChange[]; hidden: readonly string[]; today: string;
  weeks: number; meso: MesocycleConfig | undefined;
}): ScheduleWeek[];
```

- Walk each week Monday to Sunday and use `formatOn(changes, date)` for each day. Standard days use the template's weekday and ignore `hidden`, as now. Cardio-week days use `slotOn`; rest gives no row. Rotation days give a row only for a workout finished that day.
- Workout statuses keep today's rules. A cardio row is `completed` when a `liss` or `intervals` log has that date.
- When today's format is the rotation, `Schedule` shows an "Up next" list instead of weeks: one pass of the loop from the next workout, as "B · L1 · Lower (Full)". The 4/6/8/12-week buttons are hidden.
- The sheet gets an optional `upNextLabel` prop. When set, it replaces the date heading, hides Skip and Restore, and shows "Use on Today · L1".
- A cardio row links to `/cardio` instead of opening the sheet.

- [ ] **Step 1: Write failing tests** (today is Wed 2026-11-11):

| Test | Expect |
|---|---|
| standard | U1, L1, U2, L2, U3, L3, S1 on 11-09 to 11-15; Mon and Tue `missed`, Wed `today` |
| cardioWeek since 11-02 | rows Mon to Sat, none on Sunday; Wed is a cardio row |
| that Wed with an `occupational` log, then with a `liss` log | `today`, then `completed` |
| rotation from 11-11, standard before, U1 finished Mon | Mon `completed`, Tue L1 `missed`, no rows from Wed on |
| cardioWeek from 11-11, standard before | Mon and Tue are the standard U1 and L1 |
| rotation since 11-02, nothing trained | no `missed` row |

- [ ] **Step 2:** Run `npx vitest run tests/programSchedule.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Move `buildSchedule` out and implement it. Update `Schedule`, the sheet and the Program workout buttons (`workoutName`; "A · U1" in the rotation).
- [ ] **Step 4:** Add e2e: in the rotation, Schedule lists "Up next" and never shows "missed". In the cardio week, Wednesday shows Cardio.
- [ ] **Step 5:** Run both. Expected: PASS.
- [ ] **Step 6:** Commit "Make Schedule follow the program format".

### Task 4: Today follows the format

**Files:** Create `src/components/OffDayCard.tsx`. Modify `TodayView.tsx`, `hooks.ts`, `ProgramEditor.tsx`, `e2e/program-format.spec.ts`.

**Interfaces**

- Consumes: Tasks 1 and 2.
- Produces in `hooks.ts`: `useTodaySuggestion(): { suggestion: DaySuggestion; format: ProgramFormat } | undefined`, undefined until templates, sessions, hidden workouts and format have loaded.

Changes:

- `TodayView`, `useTodayPlanTemplateId` and `ProgramEditor` use an explicit pick for today, else the suggestion, else `nextWorkout`, else U1.
- Remove the `TodayView` effect that saves the suggestion as today's pick. Only taps save a pick.
- Today shows "Loading…" until the suggestion is known, so the wrong workout never flashes.
- Off day means the suggestion is cardio or rest, and there is no pick. Then `trainLabel` is null, the session dock and "Start workout" are hidden, the status line says "Cardio day" or "Rest day", and `OffDayCard` fills the workout area unless prescribed workouts are hidden.
- `OffDayCard` copy: "Cardio day" with a "Log cardio" link to `/cardio`, or "Cardio day · done" once logged; "Rest day" with "Nothing planned today." Both offer "Do U2 instead" when there is a next workout, which saves it as today's pick.
- The Sunday screen needs `format === 'standard'`.
- Workout names on Today use `workoutName`.

- [ ] **Step 1: Write failing e2e tests:**
  - Open Today on Monday (U1), switch to a rotation starting with L1, return to Today: "Train · L1".
  - Rotation with U1 finished on 2026-11-02 (`seedHistoryWeeks(1)`): Today shows "Train · L1", with no "Monday" or "Tuesday" in the workout name.
  - Start and finish L1: Today still shows L1 after a reload. With the clock a day later: "Train · U2".
  - Cardio week on Wednesday: "Cardio day", no Train button. Log LISS: "Cardio day · done". "Do U2 instead" brings "Train · U2".
  - Rotation on Sunday: no "Monday's workout" screen.
- [ ] **Step 2:** Run `npx playwright test e2e/program-format.spec.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5:** Run `npm run check` and `npm run test:e2e`. Expected: all pass, with no existing Today or Sunday test changed.
- [ ] **Step 6:** Add rows to `docs/decisions.md` (one setting per change date; suggestions are never saved as picks; work shifts don't complete a cardio day). Finish the task file. Commit "Make Today follow the program format", push the branch and open the PR.

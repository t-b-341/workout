# Task 025: 7-day weight average, mental quickness, no stress in Check in

## Goal

Tristian asked for a 7-day average on the weight tracker, a mental quickness rating in Check in, and no stress question there because it is redundant.

## How it works

- **Weight:** the average covers every weigh-in on a day and the 6 days before it. It shows on the Bodyweight card in Daily Check-In and in History (chart and list). It replaces an average of the last 4 weigh-ins.
- **Mental quickness:** a required 1–5 rating after Focus, Sluggish to Quick, smooth. It syncs and is in the JSON export. It doesn't affect scores or workouts.
- **Stress:** Check in and Train no longer ask. Stress check on Daily Check-In stays, and past ratings are kept. The recovery score, trends and exports use only rows with a stress rating.
- Support is offered at mood 2 or lower, or anxiety 4 or higher (it was stress 4 or higher).

## Approaches considered

- Count anxiety as stress in the recovery score: rejected, it would mix two different things in the stress history.
- Save a neutral stress rating with each check-in: rejected, it would be made-up data.
- Leave the rating empty: chosen, approved 2026-12-28.

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes (Mobile Chrome locally, both browsers in CI)
- [x] The migration is applied in production before merging

## Files likely touched

src/lib/{checkinFlow,types,recovery,stats,exportLocalDump,exportModelSchema,exportRoutineMarkdown,mesoAnalysis}.ts, src/components/{CheckInSheet,RecoveryView,HistoryView,BodyweightQuickLog}.tsx, supabase/migrations/, tests/, e2e/checkin.spec.ts, docs/decisions.md

## Status

Ready for review

## Review notes

- `20261229043719_checkin_mental_quickness.sql` is applied in production. The file was renamed to match the version recorded there; its SQL is unchanged.
- A check-in without a stress rating isn't listed under Stress check, so it can't be removed from there.

## Lessons

- Playwright's browsers stall at random on Tristian's PC, on master too. PR #34 traced it to the WSL desktop variables: unset them before running e2e locally. CI is unaffected.

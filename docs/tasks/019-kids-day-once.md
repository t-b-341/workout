# Task 019: Ask kids day once a day

## Goal

Kids day describes the whole day, so ask it once, next to School load, instead of with every check-in.

## How it works

- The first Check in (or Train that asks the full check-in) of the day asks **Kids day today?** No / Yes. It needs an answer, like School load.
- No is saved as `kidsDay: false`, so it counts as answered. The question comes back the next local day.
- The Kids day checkbox on the stress check and the `kids` tag on the check-in sheet are gone. Old entries keep theirs.
- A kids day already logged today on a stress check counts as answered.
- No database change: `stress_logs.kids_day` already exists.

## Done when

- [x] Kids day is asked once per local day, and No counts as answered
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/{checkinFlow,types}.ts, src/components/{CheckInSheet,RecoveryView}.tsx, tests/checkinFlow.test.ts, e2e/checkin.spec.ts, docs/decisions.md

## Status

Ready for review

## Review notes

## Lessons

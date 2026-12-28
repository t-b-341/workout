# Task 024: Choose your program format

## Goal

Choose how training is organized at the top of Program, and have the app follow it. A missed day or a kids week should move the plan back, not leave you "behind" (our reading of the why).

**Design** (approved 2026-12-27):

- **Current format** card at the top of Program with three choices. The default is Standard week.
- **Standard week:** works as it does now. Each workout has its own weekday.
- **A/B/C rotation:** you choose which existing workouts are in the loop and their order. Letters follow the order. Default: U1, L1, U2, L2, U3, L3.
  - The next workout is the one after the last loop workout you finished. Workouts outside the loop, Quick Sessions, skips and days off don't move it.
  - Today keeps showing a workout you started or finished until the day ends.
  - Schedule shows one pass of the loop as "Up next", without dates. Nothing is marked missed.
- **Upper/lower + cardio:** Mon U1, Tue L1, Wed cardio, Thu U2, Fri L2, Sat cardio, Sun rest. Each day can be changed to any workout, cardio or rest.
  - A cardio day is done once cardio is logged that day.
  - On cardio and rest days, Today says so and offers the next workout instead.
- **Switching** is allowed anytime. It never changes logged workouts or weights. Each day is judged by the format in use on that day.
- You can still pick any workout on Today.
- The choice syncs between devices.

**Our calls, not in the approved design:**

- Work-shift entries on the Cardio page don't complete a cardio day.
- In the cardio week, doing the next workout on a cardio or rest day counts for its planned day, which becomes rest. Cardio it replaced isn't marked missed.
- On cardio and rest days, HRV and naps can be logged without a Train check-in. The entry attaches to the next workout's session for that day, and training after all still asks the readiness questions.
- Workouts hidden in Settings drop out of the loop. In the cardio week, their day becomes rest.
- A workout can appear only once in the loop.
- Finishing a loop workout out of order continues from that one, so the ones in between wait for the next pass.
- Outside Standard week, names drop the weekday ("Upper (Full)", not "Monday — Upper (Full)").
- The Sunday "Monday's workout" screen shows only in Standard week.
- Sunday's optional workout moves to the end of its week in Schedule. Today it is dated the Sunday before.

**Not included:** building new workouts, moving a workout's exercises, weekday labels in the Markdown and text exports, and `adherence.ts` (no screen uses it).

**Approaches considered:** existing workouts in a loop (picked: weights and history carry over); new workouts you build (more flexible, but a bigger job, and you would have to fill them in). For storage: the synced settings from task 014 (picked: no migration); a table of its own (needs a migration and gains nothing).

## Done when

- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

See [024-program-format-plan.md](024-program-format-plan.md).

## Status

Ready for review

## Review notes

- The choice is saved under `program:format:v1:<date>`, one row per day it changed.
- Program adds an old May 20 L1 session by itself, so the browser tests seed a later finished U1 to get a known "next" workout.
- On WSL, the Playwright browsers stall if they inherit the desktop variables (`WAYLAND_DISPLAY`, `DISPLAY`, `DBUS_SESSION_BUS_ADDRESS`, `PULSE_SERVER`). The browser tests were run with those unset.

## Lessons

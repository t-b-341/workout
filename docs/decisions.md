# Decisions

Append new rows; don't edit old ones.

| date | decision | why |
|------|----------|-----|
| 2026-12-05 | Pin Node to 22 (`.nvmrc`) | Node 26's built-in `localStorage` broke tests |
| 2026-12-05 | `npm run check` (lint + typecheck + unit tests) is the done test | One command defines "done" for every task |
| 2026-12-06 | Take ESLint 10 despite eslint-config-next's plugins only declaring `eslint` ^9; pin `settings.react.version` | All rules still fire and checks pass; pin avoids eslint-plugin-react's crash on ESLint 10's removed `context.getFilename()` (task 002) |
| 2026-12-22 | Name new migrations by UTC timestamp | Task 006's migration was recorded in production as `20261220183136`; a four-digit file would sort before it (task 007) |
| 2026-12-22 | Show the `coffee` tier as "Quick/Custom" but keep the stored value | Past sessions and saved loadouts keep working with no migration (task 008) |
| 2026-12-22 | Automatic weight increases are off by default, with a per-device switch | Fixed sets, with the effort chosen on the day, suit Tristian better than being told to add weight (task 010) |
| 2026-12-22 | The Road ahead projection follows the best day in each two weeks and skips gaps and lone easy days | Easy days, missed weeks and kids weeks shouldn't look like falling behind (task 010) |
| 2026-12-22 | Quick/Custom lists come from the exercise table, grouped by `pattern` with a few overrides and an Other fallback | A hardcoded list silently hid 21 of 55 exercises (task 011) |
| 2026-12-22 | Swap offers every exercise, current family first, instead of only that family | Any exercise is reachable from any preset, and close variants stay at the top (task 011) |
| 2026-12-22 | Queued workouts get their own synced table, not a status on `session_logs` | Nothing in history, progression or trends can count them by mistake (task 013) |
| 2026-12-22 | A queued workout leaves the queue on Finish, not on Start | A quick session can't be reopened after leaving it, so removing it on Start could lose the plan (task 013) |
| 2026-12-23 | Preferences sync through one table, `user_settings`, with a row per setting, list item, day or field | Two devices changing different things keep both changes (task 014) |
| 2026-12-23 | At first sync the phone's old settings beat the PC's; after that the latest edit wins | Tristian: "generally the phone should beat the PC". Old values are kept as separate read-only rows, so sync order doesn't matter (task 014) |
| 2026-12-23 | Overwhelm contacts stay on each device for now | They are other people's details, and Tristian hasn't chosen to upload them (task 014) |
| 2026-12-23 | Synced settings are switched off, never deleted | A pull only sees changed rows, so another device would miss a delete (task 014) |
| 2026-12-23 | A full pull leaves alone any row that is queued, or was uploaded after it asked the server, in every table | The server's answer is older than that change; it could drop a new row or bring back a deleted one (task 014) |
| 2026-12-23 | Quick Session sits beside Check in at the top of Today, not inside More | Tristian wants both one tap away; side by side adds no height, so Start workout stays above the nav (task 016) |
| 2026-12-24 | Bonk Check-ins get their own table, not fields on `stress_logs` | Every row there needs a stress rating, so they would skew stress averages and the recovery score (task 017) |
| 2026-12-24 | A No counts as a no-drink day only when logged from 8pm or afterwards; other days are unknown | A No at noon says nothing about the evening, and a missing entry isn't an alcohol-free day (task 017) |
| 2026-12-24 | Bonk patterns need 5 days on each side, and never feed the recovery score or prescriptions | Tristian wants to spot patterns; small samples would mislead (task 017) |
| 2026-12-24 | A day's drinks are the higher of tapped drinks and drinks on check-ins, not the sum | Both describe the same drinks (task 018) |
| 2026-12-24 | The + 1 drink button sits in the Bonk sheet, not on Today | Tristian picked it: two taps, but hard to hit by accident, and the top row stays at three buttons (task 018) |
| 2026-12-25 | Kids day is asked once a day beside School load; the stress-check checkbox and the `kids` tag are gone | It describes the whole day, so asking at every check-in was noise. No is saved, so it isn't asked again (task 019) |
| 2026-12-25 | Kids day moves out of Check in to its own card under Work day on Today, saved as one synced setting per day | Tristian asked for it there. Like Work day, it can be changed or cleared, and a kids day no longer needs a check-in (task 020) |
| 2026-12-25 | Supplements ask about yesterday, on Today and Daily Check-In; a row's `date` stays the day they were taken | Tristian: asking about the day before makes more sense, as today isn't over. History and the export keep their meaning (task 021) |
| 2026-12-25 | Day's notes and Macro trend hint live only on Daily Check-In; the hint is a row there, not a banner | Tristian asked to move them off Today; the banner vanished when there was no hint (task 021) |
| 2026-12-25 | Oral health moves from Daily Check-In to Today and asks about yesterday, like supplements | Tristian asked for it there (task 021) |
| 2026-12-27 | Anxiety and hunger are required 1–5 ratings in Check in, after Stress | They follow the other five ratings, so every check-in is complete (task 022) |
| 2026-12-27 | A check-in's anxiety marks high-anxiety days for the relationship check-in and export; neither rating feeds support offers, the recovery score or prescriptions | Without it the export would report no high-anxiety days while anxiety is being logged (task 022) |
| 2026-12-27 | Bottom nav buttons are 80px tall, set by `--nav-height`; everything above the nav is placed from it | Tristian wants easier taps on a phone, and Start workout still fits on both e2e phones (task 023) |
| 2026-12-27 | Store the program format as one synced setting per change date | Past days keep the format they were planned under, with no migration (task 024) |
| 2026-12-27 | Save a workout as today's pick only when it is tapped, never when it is suggested | A saved suggestion would stick after the format changes (task 024) |
| 2026-12-27 | Work shifts don't complete a cardio day | They are activity, not a planned session (task 024) |
| 2026-12-28 | Check in asks mental quickness and no longer asks stress; `stress_logs.rating` can be empty | Tristian finds stress redundant there. Stress check on Daily Check-In stays the one source for stress; a stand-in value would be made-up data (task 025) |
| 2026-12-28 | Check in offers support at anxiety 4 or higher instead of stress | It keeps the offer working without the stress question (task 025) |
| 2026-12-28 | The weight average covers 7 calendar days, not the last 4 weigh-ins | Tristian asked for a 7-day average (task 025) |
| 2026-12-28 | Oral health "None" is a row with nothing ticked; unticking the last item deletes the row | None is a real answer, and undoing a tap shouldn't record it. No migration needed (task 026) |
| 2026-12-29 | Sleep and wake times on Today give the hours for Check in and Train; the slider is asked only without them | Tristian picked it: one answer instead of two that could disagree (task 027) |
| 2026-12-29 | Sleep and wake times are one synced setting per wake-up day | Same as Kids day and Work day, so no migration (task 027) |
| 2026-12-29 | Martial arts classes have their own table and weekly total, and never count as cardio or a workout | Tristian asked for them not to count towards cardio; a separate table keeps every cardio total right without exceptions (task 028) |
| 2026-12-29 | A typed daily step total replaces on-feet shifts, and doesn't count as cardio; older shifts stay in the data | Tristian asked for steps instead. A web app can't read the phone's step count (task 029) |
| 2027-01-01 | Daily Check-In items are hidden from an Edit sheet on that page, as one synced setting per item; Today never reads it | Tristian asked for hiding on Daily Check-In only; 20 switches belong next to what they change, not in Settings (task 032) |
| 2027-01-01 | Caffeine moves from Daily Check-In to Today, after Sleep last night | Tristian asked for it there (task 032) |
| 2027-01-01 | History categories are picked from a Categories sheet with Show all, sharing the Daily Check-In sheet; the last one shown can't be hidden | Tristian asked for a similar feature there; an empty History would look broken (task 033) |
| 2027-01-01 | PRs opens on Bests with exercise, reps and time filters that combine; the record feed moves to Timeline | The feed only holds record-breaking sets, so it can't answer "best squat triple in August" (task 034) |
| 2027-01-01 | Bests match reps exactly, and opening PRs count in All time only | Tristian agreed to exact reps; opening PRs are dated the day they were added, not lifted (task 034) |
| 2027-01-02 | BJJ classes record technique types per position, not two separate lists | Separate lists can't say which went with which (task 035) |
| 2027-01-02 | What was worked on is stored on the class by name, and added techniques are synced settings | No new table, and past classes still read right after an added technique is removed (task 035) |

## Automation readiness

Track how often a step runs and how often its output needed hand edits. A step that keeps running with no edits is ready to automate.

| step | runs | edits needed |
|------|------|--------------|

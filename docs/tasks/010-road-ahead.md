# Task 010: Road ahead chart, and automatic increases off

**Design status:** approved by Tristian on 2026-12-22. The rule for a lone easy day was added afterwards, while planning. Plan: [010-road-ahead-plan.md](010-road-ahead-plan.md).

## Goal

Make potential progress on each lift something exciting to look at, without the app telling Tristian what to lift.

What he said (2026-12-22):

- Seeing potential progress over time excites him, and he wants to visualize it more.
- Automatic progression doesn't fit. How much he can do is mental more than physical. With fixed sets and reps he can go easier or harder and "get in and get out depending on the day".
- He can train Monday to Thursday, not Friday to Sunday. Kids weeks are much less certain, especially the coming one, with the kids off school.

**This has failed if** an easy day, a missed week or a kids week makes the app look like it's telling him off.

## What he'll see

A **Road ahead** card at the top of each lift's page:

```
Deadlift            [4 wk] [12 wk] [6 mo]
       │                         ⋰ ░░
       │              ●       ⋰░░░░░
       │        ●─────────●⋰░░░░░░
       │   ●────   ○    ○
       │      ○
       └──────────────────┼────────────
                        today      Mar
● stronger days   ○ easier days   ░ where you could be
9 deadlift days in the last 6 weeks
```

### The line

- Every day is measured by its best estimated max, as on the existing chart, so 315x8x2 and 275x5x5 compare fairly. Quick/Custom and planned days count the same.
- The past 12 weeks are split into two-week stretches ending today. The best day in each is a solid dot on the line. All other days are hollow dots and never affect it.
- If the only training in a stretch was easy (below 90% of his second-best stretch in the 12 weeks, so one huge day can't make normal days look easy), that day is a hollow dot too and the stretch counts as a gap. Otherwise one easy day in a kids week would drag the line down.
- The horizontal axis is real time, not one step per workout.

### Gaps and kids weeks

- A stretch with no training is skipped. The line joins the days on either side; it never drops to zero.
- No empty-week markers, streaks, missed-day counts or weekly targets.
- "Days in the last 6 weeks" is a plain count, hidden when it's zero. It has no "out of" number and no comparison with an earlier period.
- Nothing asks him to mark a week as a kids week.

### The future

- The middle line carries on the trend of the solid dots, using the median slope so one great day can't bend it.
- Gains taper: the weekly gain halves every 12 weeks, because a straight line over 6 months would overpromise.
- The shaded range comes from the slower and faster slopes in his own history, and widens with time. No projected gain starts faster than 1% a week, so a noisy history can't draw a silly climb.
- It opens on 12 weeks. The buttons switch between 4 weeks, 12 weeks and 6 months.

| His data | What the card says |
|---|---|
| Solid dots in 3 or more stretches, trending up | Line and range, e.g. "Could be around 410–430 by mid-March" |
| Flat or falling trend | Level range and "Holding steady around 400". Never "declining" |
| Fewer than 3 stretches with training | His dots, and "A few more weeks of deadlifts and the road ahead appears here" |
| Nothing logged for this lift | No card |

Numbers are rounded to 5 lb and called estimates.

### Goals

If the lift has an active estimated-max goal, its target is a horizontal line. When the range reaches it within 6 months, the card gives a rough window ("405 could land between March and May"). Otherwise it shows the line only. Deadlines and "behind" are never shown here. Working-weight and rep goals stay on the Goals tab.

## Automatic increases

A new Settings switch, **Raise weights automatically**, is **off** by default. While it's off:

- Finishing a planned day, importing a workout, and the prompt between training blocks don't raise any weight. Weights change only when he edits them.
- The advanced / held / skipped counts disappear from the finish screen and recap, along with "Re-run progression".

Turning it on brings back today's behavior exactly. It's saved per device, like the other Today settings. Quick/Custom is unchanged: he keeps typing the weight, sets and reps he feels like.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Follow the stronger days (chosen)** | Easy days and gaps don't hurt it. Needs about 6 weeks of history |
| Best case plus real pace | Assumes a weight jump every session, which isn't how he trains. Dropped after his feedback |
| Trend through every workout | Simplest, but an easy day would pull the line down |

## Not included

- Changes to the progression rules, or any suggested weights
- An all-lifts overview, cardio or bodyweight projections
- Changing which workout Today suggests on Friday to Sunday
- Changes to the database or sync

## Calls made here, for Tristian to check

- The switch is off by default. He said automatic progression doesn't fit, but hasn't directly confirmed turning it off for planned days.
- Two-week stretches, 12 weeks of history, and gains halving every 12 weeks are starting values, easy to tune.
- Deload and light days are treated like any easier day.
- Lifts with no meaningful max (planks, ab rollouts, cardio) get no card.

## Left to the builder

- The projection is a pure function in `src/lib`, with unit tests for gaps, easy days, flat and falling trends, too little history and goal windows.
- The chart is hand-drawn SVG like the others, with no new package. It must fit a phone without sideways scrolling and work for screen readers.

## Done when

- [x] An easy day added to a history leaves the line and range unchanged
- [x] A two-week gap doesn't lower the line
- [x] With the switch off, none of the three places changes a weight; with it on, they behave as before
- [x] `npm run check` passes
- [x] `npm run test:e2e` passes

## Files likely touched

src/lib/roadAhead.ts (new), src/lib/todayPrefs.ts, src/lib/importCompletedSession.ts, src/lib/sessionRecap.ts, src/components/RoadAheadCard.tsx (new), LiftDetailView.tsx, TodayView.tsx, SessionRecapSheet.tsx, MesoBoundaryPromptCard.tsx, SettingsView.tsx, tests/, e2e/

## Status

Ready for review

## Review notes

- The program export also says when automatic increases are off.
- An independent review found three problems, all fixed: one huge day could take over the projection, an easy oldest day counted as a stronger one, and a long break showed "0 days".
- On Safari, a settings switch can miss its own update during the first sync, though the setting is saved. The new switch works around it. The older switches still have it.

Left for later (minor):

- Light days still say "Progression won't advance", even with the switch off.
- A very fast climb hits the 1% cap and shows one number instead of a range.
- A goal far above current strength squeezes the dots together.
- Finishing with the switch off, then turning it on and reopening the recap, says progression was applied.
- The new switch briefly looks off while Settings loads.

## Lessons

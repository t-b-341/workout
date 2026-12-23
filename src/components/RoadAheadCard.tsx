'use client';

import { useId, useState } from 'react';
import {
  HISTORY_DAYS,
  daysLine,
  goalWindowText,
  roadAheadSummary,
  type Horizon,
  type RoadAhead,
} from '@/lib/roadAhead';
import { addDaysIso, daysBetweenIso, fmtDate } from '@/lib/time';

const HORIZONS: readonly { weeks: Horizon; label: string }[] = [
  { weeks: 4, label: '4 wk' },
  { weeks: 12, label: '12 wk' },
  { weeks: 26, label: '6 mo' },
];

type Props = {
  road: RoadAhead;
  liftName: string;
  /** Estimated-max goal in lb, or null. */
  goalTarget: number | null;
};

/** Where a lift could go, in the lifter's own numbers. Never sets a target or a weight. */
export function RoadAheadCard({ road, liftName, goalTarget }: Props) {
  const [horizon, setHorizon] = useState<Horizon>(12);
  const titleId = useId();
  const learning = road.status === 'learning';
  const summary = roadAheadSummary(road, liftName, horizon);
  const days = daysLine(road, liftName);
  const goalText = goalTarget === null ? null : goalWindowText(road, goalTarget);

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-sm font-medium text-zinc-200">
          Road ahead
        </h2>
        {!learning && (
          <div role="group" aria-label="How far ahead" className="flex gap-1">
            {HORIZONS.map(({ weeks, label }) => (
              <button
                key={weeks}
                type="button"
                aria-pressed={horizon === weeks}
                onClick={() => setHorizon(weeks)}
                className={`h-10 px-3 rounded-lg text-xs font-medium border ${
                  horizon === weeks
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {road.dots.length > 0 && (
        <RoadChart
          road={road}
          horizon={horizon}
          goalTarget={learning ? null : goalTarget}
          label={goalText ? `${summary}. ${goalText}` : summary}
        />
      )}

      <div className="space-y-1">
        <p className={learning ? 'text-sm text-zinc-300' : 'text-base font-medium text-zinc-100'}>{summary}</p>
        {goalText && <p className="text-sm text-emerald-300">{goalText}</p>}
        {days && <p className="text-sm text-zinc-400">{days}</p>}
      </div>

      {road.dots.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            stronger days
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full border-[1.5px] border-zinc-400" />
            easier days
          </span>
          {!learning && (
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-4 rounded-sm bg-amber-500/30" />
              where you could be
            </span>
          )}
          <span className="text-zinc-500">Estimated max, in lb.</span>
        </div>
      )}
    </section>
  );
}

const W = 320;
const H = 200;
const PAD = { l: 32, r: 10, t: 12, b: 24 };

/** Two to five round numbers inside the range. */
function yTicks(min: number, max: number): number[] {
  const step = [5, 10, 20, 25, 50, 100, 200, 500].find((s) => (max - min) / s <= 4) ?? 1000;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
  return ticks;
}

function RoadChart({
  road,
  horizon,
  goalTarget,
  label,
}: {
  road: RoadAhead;
  horizon: Horizon;
  goalTarget: number | null;
  label: string;
}) {
  const strong = road.dots.filter((d) => d.strong);
  const future = road.future.slice(0, horizon + 1);
  const start = addDaysIso(road.today, -HISTORY_DAYS);
  const end = future.length > 0 ? future[future.length - 1].date : road.today;

  const values = [
    ...road.dots.map((d) => d.e1rm),
    ...future.flatMap((p) => [p.low, p.high]),
    ...(goalTarget === null ? [] : [goalTarget]),
  ];
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  // At least 10 lb of room, so a single dot or a flat trend still has a scale.
  const margin = Math.max((highest - lowest) * 0.05, 5);
  const [min, max] = [lowest - margin, highest + margin];

  const span = daysBetweenIso(start, end);
  const x = (date: string) => PAD.l + (daysBetweenIso(start, date) / span) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + ((max - v) / (max - min)) * (H - PAD.t - PAD.b);
  const line = (pts: [string, number][]) =>
    pts.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const lastStrong = strong.at(-1);
  const goalY = goalTarget === null ? 0 : y(goalTarget);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label} className="block">
      {yTicks(min, max).map((v) => (
        <g key={v}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="stroke-zinc-800" strokeWidth={1} />
          <text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="fill-zinc-500 text-[10px]">
            {v}
          </text>
        </g>
      ))}

      {future.length > 0 && (
        <>
          <line
            x1={x(road.today)}
            x2={x(road.today)}
            y1={PAD.t}
            y2={H - PAD.b}
            className="stroke-zinc-700"
            strokeWidth={1}
          />
          <polygon
            points={`${line(future.map((p) => [p.date, p.high]))} ${line([...future].reverse().map((p) => [p.date, p.low]))}`}
            className="fill-amber-500/25"
          />
          <polyline
            points={line([
              ...(lastStrong ? [[lastStrong.date, lastStrong.e1rm] as [string, number]] : []),
              ...future.map((p) => [p.date, p.mid] as [string, number]),
            ])}
            fill="none"
            className="stroke-amber-400"
            strokeWidth={2}
            strokeDasharray="5 4"
            strokeLinejoin="round"
          />
        </>
      )}

      {goalTarget !== null && (
        <>
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={goalY}
            y2={goalY}
            className="stroke-emerald-400"
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          <text x={PAD.l + 4} y={goalY < PAD.t + 14 ? goalY + 12 : goalY - 4} className="fill-zinc-300 text-[10px]">
            goal {goalTarget}
          </text>
        </>
      )}

      <polyline
        points={line(strong.map((d) => [d.date, d.e1rm]))}
        fill="none"
        className="stroke-amber-500"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {road.dots.map((d) =>
        d.strong ? (
          <circle key={d.date} cx={x(d.date)} cy={y(d.e1rm)} r={4} className="fill-amber-500 stroke-zinc-900" strokeWidth={1.5} />
        ) : (
          <circle key={d.date} cx={x(d.date)} cy={y(d.e1rm)} r={3.25} className="fill-zinc-900 stroke-zinc-400" strokeWidth={1.5} />
        ),
      )}

      <text x={PAD.l} y={H - 6} className="fill-zinc-500 text-[10px]">
        {fmtDate(start, 'MMM d')}
      </text>
      <text
        x={x(road.today)}
        y={H - 6}
        textAnchor={future.length > 0 ? 'middle' : 'end'}
        className="fill-zinc-300 text-[10px]"
      >
        today
      </text>
      {future.length > 0 && (
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-zinc-500 text-[10px]">
          {fmtDate(end, 'MMM d')}
        </text>
      )}
    </svg>
  );
}

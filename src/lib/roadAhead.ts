import type { LiftSessionPoint } from './stats';
import { addDaysIso, daysBetweenIso, fmtDate } from './time';
import type { Lift, UserGoal } from './types';

/**
 * Where a lift could go, read from the stronger days. Easy days and gaps never
 * pull the outlook down, and nothing here changes a prescription.
 * Rules and reasons: docs/tasks/010-road-ahead.md.
 */

export type Horizon = 4 | 12 | 26;
export type RoadDot = { date: string; e1rm: number; strong: boolean };
export type RoadPoint = { date: string; week: number; low: number; mid: number; high: number };
export type RoadAhead = {
  today: string;
  status: 'rising' | 'steady' | 'learning';
  /** Last 12 weeks, oldest first. */
  dots: RoadDot[];
  daysLast6Weeks: number;
  /** Null only while learning. */
  level: number | null;
  /** Weeks 0..26; empty while learning. */
  future: RoadPoint[];
};

export const HISTORY_DAYS = 84;
const STRETCH_DAYS = 14;
const COUNT_DAYS = 42;
const FUTURE_WEEKS = 26;
const MIN_STRONG_DAYS = 3;
/** Below this share of the usual best, a stretch's best was an easy day. */
const STRONG_SHARE = 0.9;
/** Closer pairs of days turn small differences into wild slopes. */
const MIN_PAIR_DAYS = 7;
const STEADY_SHARE_PER_WEEK = 0.001;
const MAX_SHARE_PER_WEEK = 0.01;
const STEADY_SPREAD = 0.025;
/** The weekly gain halves every this many weeks. */
const HALF_LIFE_WEEKS = 12;

/** These log assistance or added load, but the dots show total weight moved, so a goal can't share the axis. */
const NO_GOAL_LIFT_IDS = new Set(['p1_assisted', 'p1_bw']);

export function hasRoadAhead(lift: Lift): boolean {
  return (
    lift.repUnit === 'reps' &&
    lift.loadUnit !== 'none' &&
    lift.equipment !== 'cardio' &&
    lift.equipment !== 'time'
  );
}

/** Linear-interpolated quantile of an ascending, non-empty list. */
function quantile(sorted: number[], q: number): number {
  const i = (sorted.length - 1) * q;
  const lo = sorted[Math.floor(i)];
  const hi = sorted[Math.ceil(i)];
  return lo + (hi - lo) * (i - Math.floor(i));
}

const ascending = (values: number[]) => [...values].sort((a, b) => a - b);
const median = (values: number[]) => quantile(ascending(values), 0.5);

function markStrongDays(days: { date: string; e1rm: number }[], today: string): RoadDot[] {
  const bestByStretch = new Map<number, { date: string; e1rm: number }>();
  for (const d of days) {
    const stretch = Math.floor(daysBetweenIso(d.date, today) / STRETCH_DAYS);
    const best = bestByStretch.get(stretch);
    if (!best || d.e1rm >= best.e1rm) bestByStretch.set(stretch, d);
  }
  // The second-highest best, so one huge day can't make the normal ones look easy.
  const bests = [...bestByStretch.values()].sort((a, b) => b.e1rm - a.e1rm);
  const usualBest = (bests[1] ?? bests[0])?.e1rm ?? 0;
  const strongDates = new Set(
    bests.filter((b) => b.e1rm >= usualBest * STRONG_SHARE).map((b) => b.date),
  );
  return days.map((d) => ({ ...d, strong: strongDates.has(d.date) }));
}

function weeklySlopes(strong: RoadDot[]): number[] {
  const slopes: number[] = [];
  strong.forEach((a, i) => {
    for (const b of strong.slice(i + 1)) {
      const days = daysBetweenIso(a.date, b.date);
      if (days >= MIN_PAIR_DAYS) slopes.push(((b.e1rm - a.e1rm) / days) * 7);
    }
  });
  return ascending(slopes);
}

function gainAfter(weeks: number, slope: number): number {
  return slope * (HALF_LIFE_WEEKS / Math.LN2) * (1 - 2 ** (-weeks / HALF_LIFE_WEEKS));
}

export function buildRoadAhead(
  points: Pick<LiftSessionPoint, 'date' | 'best1RM'>[],
  today: string,
): RoadAhead | null {
  const bestByDate = new Map<string, number>();
  for (const p of points) {
    if (p.date > today || !(p.best1RM > 0)) continue;
    bestByDate.set(p.date, Math.max(bestByDate.get(p.date) ?? 0, p.best1RM));
  }
  if (bestByDate.size === 0) return null;

  const daysAgo = (date: string) => daysBetweenIso(date, today);
  const recent = [...bestByDate]
    .map(([date, e1rm]) => ({ date, e1rm }))
    .filter((d) => daysAgo(d.date) < HISTORY_DAYS)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const dots = markStrongDays(recent, today);
  const base = { today, dots, daysLast6Weeks: dots.filter((d) => daysAgo(d.date) < COUNT_DAYS).length };

  const strong = dots.filter((d) => d.strong);
  const slopes = weeklySlopes(strong);
  if (strong.length < MIN_STRONG_DAYS || slopes.length === 0) {
    return { ...base, status: 'learning', level: null, future: [] };
  }

  const future = (at: (week: number) => Pick<RoadPoint, 'low' | 'mid' | 'high'>): RoadPoint[] =>
    Array.from({ length: FUTURE_WEEKS + 1 }, (_, week) => ({
      date: addDaysIso(today, week * 7),
      week,
      ...at(week),
    }));

  const typical = median(strong.map((d) => d.e1rm));
  const slope = quantile(slopes, 0.5);
  if (slope <= typical * STEADY_SHARE_PER_WEEK) {
    return {
      ...base,
      status: 'steady',
      level: typical,
      future: future(() => ({
        low: typical * (1 - STEADY_SPREAD),
        mid: typical,
        high: typical * (1 + STEADY_SPREAD),
      })),
    };
  }

  const last = strong[strong.length - 1];
  const level = median(strong.map((d) => d.e1rm + (slope * daysBetweenIso(d.date, last.date)) / 7));
  const capped = (s: number) => Math.min(Math.max(0, s), level * MAX_SHARE_PER_WEEK);
  const low = capped(Math.min(quantile(slopes, 0.25), slope * 0.75));
  const mid = capped(slope);
  const high = capped(Math.max(quantile(slopes, 0.75), slope * 1.25));
  return {
    ...base,
    status: 'rising',
    level,
    future: future((week) => ({
      low: level + gainAfter(week, low),
      mid: level + gainAfter(week, mid),
      high: level + gainAfter(week, high),
    })),
  };
}

const roundTo5 = (lb: number) => Math.round(lb / 5) * 5;

function roughDate(iso: string): string {
  const day = Number(iso.slice(8));
  const part = day <= 10 ? 'early ' : day <= 20 ? 'mid-' : 'late ';
  return `${part}${fmtDate(iso, 'MMMM')}`;
}

export function roadAheadSummary(road: RoadAhead, liftName: string, horizon: Horizon): string {
  if (road.status === 'learning' || road.level === null) {
    return `A few more weeks of ${liftName} and the road ahead appears here`;
  }
  if (road.status === 'steady') return `Holding steady around ${roundTo5(road.level)}`;
  const { low, high, date } = road.future[horizon];
  const [from, to] = [roundTo5(low), roundTo5(high)];
  return `Could be around ${from === to ? from : `${from}–${to}`} by ${roughDate(date)}`;
}

/** Null after a long break, when a zero would read as a telling-off. */
export function daysLine(road: RoadAhead, liftName: string): string | null {
  const n = road.daysLast6Weeks;
  if (n === 0) return null;
  return `${n} ${liftName} ${n === 1 ? 'day' : 'days'} in the last 6 weeks`;
}

export function goalTargetFor(liftId: string, goals: UserGoal[]): number | null {
  if (NO_GOAL_LIFT_IDS.has(liftId)) return null;
  const targets = goals
    .filter((g) => g.liftId === liftId && g.metric === '1rm' && g.active && !g.achievedAt)
    .map((g) => g.targetValue);
  return targets.length > 0 ? Math.max(...targets) : null;
}

export function goalWindowText(road: RoadAhead, target: number): string | null {
  if (road.status !== 'rising' || road.level === null) return null;
  // Rounding noise can leave the level a hair under a target already reached.
  if (target <= road.level + 0.5) return null;
  const earliest = road.future.find((p) => p.high >= target);
  if (!earliest) return null;
  const latest = road.future.find((p) => p.low >= target);
  const from = fmtDate(earliest.date, 'MMMM');
  if (!latest) return `${target} could land as early as ${from}`;
  const to = fmtDate(latest.date, 'MMMM');
  return from === to
    ? `${target} could land in ${from}`
    : `${target} could land between ${from} and ${to}`;
}

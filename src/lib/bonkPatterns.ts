/**
 * Pure logic for the Bonk patterns card (task 017): how drinking and desire line up with
 * sleep, mood, energy, work and training over the last 30 days. Associations only.
 */
import { format } from 'date-fns';
import { BONK_DAY_START_HOUR } from '@/lib/bonkCheckin';
import { groupByDate } from '@/lib/mood';
import { addDaysIso } from '@/lib/time';
import type { BonkCheckin, BonkDrink, SessionLog, SleepLog, StressLog } from '@/lib/types';

export const BONK_WINDOW_DAYS = 30;
/** Fewest days (or entries) on each side before an average is shown. */
export const BONK_MIN_SAMPLES = 5;
/** A No logged before this hour says nothing about the evening. */
const DRY_FROM_HOUR = 20;

export type BonkDay = { drank: boolean; drinks: number };
export type DayAverage = { avg: number | null; days: number };
export type BonkComparison = {
  key: 'sleep' | 'mood' | 'energy';
  drinking: DayAverage;
  dry: DayAverage;
  ready: boolean;
};
export type DesireAverage = { avg: number; entries: number };
export type DesireSplit = { on: DesireAverage; off: DesireAverage };

export type BonkPatternsInput = {
  today: string;
  entries: readonly BonkCheckin[];
  /** Tapped drinks. */
  drinks: readonly BonkDrink[];
  sleep: readonly SleepLog[];
  checkins: StressLog[];
  sessions: readonly SessionLog[];
  /** Days with a logged work shift. */
  workDates: readonly string[];
};

export type BonkPatterns = {
  drinkingDays: number;
  dryDays: number;
  /** Days in the window with no entry, or only an early No. */
  unknownDays: number;
  /** The next three are null until there are enough days. */
  drinksPerDrinkingDay: number | null;
  /** Median clock time, e.g. "8:10pm". The first drink is only known from tapped drinks. */
  usualFirstDrink: string | null;
  usualLastDrink: string | null;
  comparisons: BonkComparison[];
  desire: {
    timeOfDay: Array<{ label: string } & DesireAverage>;
    context: Array<{ label: string } & DesireAverage>;
    workday: DesireSplit | null;
    workout: DesireSplit | null;
  };
};

function mean(values: readonly number[]): number | null {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/**
 * Days known to be drinking or no-drink days. Unknown days are absent.
 * Check-ins and tapped drinks describe the same drinks, so the higher total counts, not the sum.
 */
export function classifyBonkDays(
  entries: readonly BonkCheckin[],
  drinks: readonly BonkDrink[] = [],
): Map<string, BonkDay> {
  const days = new Map<string, BonkDay>();
  for (const e of entries) {
    const known = days.get(e.date);
    if (e.drank) {
      days.set(e.date, { drank: true, drinks: (known?.drinks ?? 0) + (e.drinks ?? 0) });
    } else if (!known && new Date(e.loggedAt) >= new Date(`${e.date}T${DRY_FROM_HOUR}:00:00`)) {
      days.set(e.date, { drank: false, drinks: 0 });
    }
  }
  const tapped = new Map<string, number>();
  for (const d of drinks) tapped.set(d.date, (tapped.get(d.date) ?? 0) + 1);
  for (const [date, count] of tapped) {
    days.set(date, { drank: true, drinks: Math.max(count, days.get(date)?.drinks ?? 0) });
  }
  return days;
}

/** Median clock time of one instant per day; times before 5am sort after the evening. */
function usualTime(instants: readonly number[]): string | null {
  if (instants.length < BONK_MIN_SAMPLES) return null;
  const minutes = instants
    .map((ms) => {
      const d = new Date(ms);
      return (d.getHours() + (d.getHours() < BONK_DAY_START_HOUR ? 24 : 0)) * 60 + d.getMinutes();
    })
    .sort((a, b) => a - b);
  const mid = Math.floor(minutes.length / 2);
  const median = minutes.length % 2 === 1 ? minutes[mid] : Math.round((minutes[mid - 1] + minutes[mid]) / 2);
  return format(new Date(2026, 0, 1, 0, median), 'h:mmaaa');
}

function instantsByDay(rows: ReadonlyArray<{ date: string; at: string }>): number[][] {
  const byDay = new Map<string, number[]>();
  for (const { date, at } of rows) byDay.set(date, [...(byDay.get(date) ?? []), Date.parse(at)]);
  return [...byDay.values()];
}

function desireAverage(entries: readonly BonkCheckin[]): DesireAverage | null {
  const avg = mean(entries.map((e) => e.desire));
  return avg != null && entries.length >= BONK_MIN_SAMPLES ? { avg, entries: entries.length } : null;
}

function desireSplit(entries: readonly BonkCheckin[], dates: ReadonlySet<string>): DesireSplit | null {
  const on = desireAverage(entries.filter((e) => dates.has(e.date)));
  const off = desireAverage(entries.filter((e) => !dates.has(e.date)));
  return on && off ? { on, off } : null;
}

/** Undefined when logged after that evening ended: the clock then isn't when the desire was felt. */
function timeOfDay(e: BonkCheckin): 'morning' | 'afternoon' | 'evening' | undefined {
  const logged = new Date(e.loggedAt);
  if (logged >= new Date(`${addDaysIso(e.date, 1)}T0${BONK_DAY_START_HOUR}:00:00`)) return undefined;
  const hour = logged.getHours();
  if (hour < BONK_DAY_START_HOUR || hour >= 17) return 'evening';
  return hour < 12 ? 'morning' : 'afternoon';
}

function desireGroups(
  labels: Iterable<string>,
  entriesFor: (label: string) => BonkCheckin[],
): Array<{ label: string } & DesireAverage> {
  return [...labels]
    .flatMap((label) => {
      const average = desireAverage(entriesFor(label));
      return average ? [{ label, ...average }] : [];
    })
    .sort((a, b) => b.avg - a.avg);
}

export function buildBonkPatterns({ today, entries, drinks, sleep, checkins, sessions, workDates }: BonkPatternsInput): BonkPatterns {
  const start = addDaysIso(today, -(BONK_WINDOW_DAYS - 1));
  const recent = entries.filter((e) => e.date >= start && e.date <= today);
  const recentDrinks = drinks.filter((d) => d.date >= start && d.date <= today);
  const days = [...classifyBonkDays(recent, recentDrinks)];
  const checkinsByDate = groupByDate(checkins);
  const sleepByDate = new Map(sleep.map((s) => [s.date, s.sleepHours]));

  const checkinAverage = (date: string, field: 'mood' | 'energy' | 'sleepHours') =>
    mean((checkinsByDate.get(date) ?? []).map((c) => c[field]).filter((v) => v != null));
  const valueOn: Record<BonkComparison['key'], (date: string) => number | null> = {
    sleep: (date) => sleepByDate.get(date) ?? checkinAverage(date, 'sleepHours'),
    mood: (date) => checkinAverage(date, 'mood'),
    energy: (date) => checkinAverage(date, 'energy'),
  };
  // The following date: sleep is logged the morning after.
  const dayAverage = (key: BonkComparison['key'], drank: boolean): DayAverage => {
    const values = days
      .filter(([, d]) => d.drank === drank)
      .map(([date]) => valueOn[key](addDaysIso(date, 1)))
      .filter((v) => v != null);
    return { avg: mean(values), days: values.length };
  };

  const worked = new Set([
    ...workDates,
    ...checkins.filter((c) => c.workDay || c.tags?.includes('work')).map((c) => c.date),
  ]);
  const trained = new Set(sessions.filter((s) => s.completedAt && s.mode !== 'skip').map((s) => s.date));
  const drinksByDay = days.flatMap(([, d]) => (d.drank ? [d.drinks] : []));
  const drinkingDays = drinksByDay.length;
  const tapped = recentDrinks.map((d) => ({ date: d.date, at: d.loggedAt }));
  const lastDrinks = recent.flatMap((e) => (e.lastDrinkAt ? [{ date: e.date, at: e.lastDrinkAt }] : []));

  return {
    drinkingDays,
    dryDays: days.length - drinkingDays,
    unknownDays: BONK_WINDOW_DAYS - days.length,
    drinksPerDrinkingDay: drinkingDays >= BONK_MIN_SAMPLES ? mean(drinksByDay) : null,
    usualFirstDrink: usualTime(instantsByDay(tapped).map((day) => Math.min(...day))),
    usualLastDrink: usualTime(instantsByDay([...tapped, ...lastDrinks]).map((day) => Math.max(...day))),
    comparisons: (['sleep', 'mood', 'energy'] as const).map((key) => {
      const drinking = dayAverage(key, true);
      const dry = dayAverage(key, false);
      return { key, drinking, dry, ready: Math.min(drinking.days, dry.days) >= BONK_MIN_SAMPLES };
    }),
    desire: {
      timeOfDay: desireGroups(['morning', 'afternoon', 'evening'], (label) => recent.filter((e) => timeOfDay(e) === label)),
      context: desireGroups(new Set(recent.flatMap((e) => e.context ?? [])), (label) =>
        recent.filter((e) => e.context?.includes(label)),
      ),
      workday: desireSplit(recent, worked),
      workout: desireSplit(recent, trained),
    },
  };
}

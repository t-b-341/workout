'use client';

import { format } from 'date-fns';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadSetting, putSetting } from './settings';
import type { UserSetting } from './types';

/** One synced setting per wake-up day: `<prefix><date>` (task 027). */
export const SLEEP_TIMES_SETTING_PREFIX = 'workout:sleeptimes:v1:' as const;

const HALF_DAY_MIN = 12 * 60;

/** Which day the sleep time falls on: the wake-up day (AM) or the day before (PM). */
export type SleepDay = 'same' | 'previous';

export type SleepTimes = {
  /** Fell asleep (estimate). Minutes from midnight at the start of the wake-up day; before midnight is negative. */
  sleepMin: number | null;
  /** Woke up. Minutes from the same midnight, 0 to 719. */
  wakeMin: number | null;
};

export type SleepTimesPayload = SleepTimes & {
  /** Empty until the day is first saved. A cleared day keeps its row with nulls, so other devices clear it too. */
  updatedAt: string;
};

export type SleepTimesForm = {
  sleepHour: string;
  sleepMinute: string;
  sleepDay: SleepDay | null;
  wakeHour: string;
  wakeMinute: string;
};

function sleepTimesKey(date: string): string {
  return `${SLEEP_TIMES_SETTING_PREFIX}${date}`;
}

function minuteIn(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

export function resolveSleepTimes(setting: unknown): SleepTimesPayload {
  const o = (setting && typeof setting === 'object' ? setting : {}) as Partial<SleepTimesPayload>;
  return {
    sleepMin: minuteIn(o.sleepMin, -HALF_DAY_MIN, HALF_DAY_MIN - 1),
    wakeMin: minuteIn(o.wakeMin, 0, HALF_DAY_MIN - 1),
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : '',
  };
}

/** Minutes past 12:00 on a 12-hour clock. null = left blank, undefined = not a valid time. Blank minutes mean :00. */
function parseClock(hour: string, minute: string): number | null | undefined {
  const h = hour.trim();
  const m = minute.trim();
  if (!h && !m) return null;
  if (!/^\d{1,2}$/.test(h) || !/^\d{0,2}$/.test(m)) return undefined;
  const hours = Number(h);
  const minutes = Number(m);
  if (hours < 1 || hours > 12 || minutes > 59) return undefined;
  return (hours % 12) * 60 + minutes;
}

/** The times to save, or what to fix first. */
export function parseSleepTimesForm(form: SleepTimesForm): SleepTimes | { error: string } {
  const sleep = parseClock(form.sleepHour, form.sleepMinute);
  const wake = parseClock(form.wakeHour, form.wakeMinute);
  if (sleep === undefined) return { error: 'Sleep time must be between 12:00 and 11:59.' };
  if (wake === undefined) return { error: 'Wake time must be between 12:00 and 11:59.' };
  if (sleep !== null && !form.sleepDay) return { error: 'Choose Previous day or Same day for the sleep time.' };
  const sleepMin = sleep === null ? null : form.sleepDay === 'previous' ? sleep - HALF_DAY_MIN : sleep;
  if (sleepMin !== null && wake !== null && sleepMin >= wake) {
    return { error: 'Sleep time must be earlier than wake time.' };
  }
  return { sleepMin, wakeMin: wake };
}

function clockParts(min: number | null): [hour: string, minute: string] {
  if (min === null) return ['', ''];
  const past12 = (min + HALF_DAY_MIN) % HALF_DAY_MIN;
  return [String(Math.floor(past12 / 60) || 12), String(past12 % 60).padStart(2, '0')];
}

export function sleepTimesToForm({ sleepMin, wakeMin }: SleepTimes): SleepTimesForm {
  const [sleepHour, sleepMinute] = clockParts(sleepMin);
  const [wakeHour, wakeMinute] = clockParts(wakeMin);
  return {
    sleepHour,
    sleepMinute,
    sleepDay: sleepMin === null ? null : sleepMin < 0 ? 'previous' : 'same',
    wakeHour,
    wakeMinute,
  };
}

/** Local clock time `min` minutes from midnight on `date`. */
function clockAt(date: string, min: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 0, min);
}

/** Time asleep in minutes, right on clock-change nights too. null until both times are in. */
export function sleepDurationMin(date: string, { sleepMin, wakeMin }: SleepTimes): number | null {
  if (sleepMin === null || wakeMin === null) return null;
  const minutes = Math.round((clockAt(date, wakeMin).getTime() - clockAt(date, sleepMin).getTime()) / 60_000);
  return minutes > 0 ? minutes : null;
}

/** Hours to two decimals (8h 15m = 8.25), as check-ins and readiness store sleep. */
export function sleepHoursFromTimes(date: string, times: SleepTimes): number | undefined {
  const minutes = sleepDurationMin(date, times);
  return minutes === null ? undefined : Math.round((minutes / 60) * 100) / 100;
}

/** e.g. "10:30 PM → 6:45 AM · 8h 15m". */
export function sleepTimesSummary(date: string, times: SleepTimes): string {
  const { sleepMin, wakeMin } = times;
  const clock = (min: number) => format(clockAt(date, min), 'h:mm a');
  if (sleepMin !== null && wakeMin !== null) {
    const total = sleepDurationMin(date, times);
    const length = total === null ? '' : ` · ${Math.floor(total / 60)}h ${total % 60}m`;
    return `${clock(sleepMin)} → ${clock(wakeMin)}${length}`;
  }
  if (sleepMin !== null) return `Asleep ${clock(sleepMin)}`;
  if (wakeMin !== null) return `Woke ${clock(wakeMin)}`;
  return 'Not logged';
}

export async function saveSleepTimes(date: string, { sleepMin, wakeMin }: SleepTimes): Promise<void> {
  await putSetting(sleepTimesKey(date), {
    sleepMin,
    wakeMin,
    updatedAt: new Date().toISOString(),
  } satisfies SleepTimesPayload);
}

/** undefined only while loading. */
export function useSleepTimesForDate(date: string): SleepTimesPayload | undefined {
  return useLiveQuery(async () => resolveSleepTimes(await loadSetting(sleepTimesKey(date))), [date]);
}

export type SleepTimeLogExport = {
  date: string;
  sleepAt: string | null;
  wakeAt: string | null;
  sleepHours: number | null;
  updatedAt: string;
};

/** One row per wake-up day with at least one time, oldest first. */
export function buildSleepTimeLogsExport(settings: readonly UserSetting[]): SleepTimeLogExport[] {
  const out: SleepTimeLogExport[] = [];
  for (const row of settings) {
    if (!row.id.startsWith(SLEEP_TIMES_SETTING_PREFIX)) continue;
    const date = row.id.slice(SLEEP_TIMES_SETTING_PREFIX.length);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const times = resolveSleepTimes(row.value);
    if (times.sleepMin === null && times.wakeMin === null) continue;
    const at = (min: number | null) => (min === null ? null : format(clockAt(date, min), "yyyy-MM-dd'T'HH:mm"));
    out.push({
      date,
      sleepAt: at(times.sleepMin),
      wakeAt: at(times.wakeMin),
      sleepHours: sleepHoursFromTimes(date, times) ?? null,
      updatedAt: times.updatedAt || row.editedAt,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

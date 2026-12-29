'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from './db';
import { putSetting } from './settings';
import { addDaysIso } from './time';
import type { UserSetting } from './types';

/** One synced setting per calendar day: `<prefix><date>` (task 029). */
export const STEPS_SETTING_PREFIX = 'workout:steps:v1:' as const;

export const MAX_STEPS = 200_000;

type StepsPayload = {
  /** null = logged, then cleared. */
  steps: number | null;
  updatedAt: string;
};

export type StepsLog = { date: string; steps: number; updatedAt: string };

/** The number typed; commas and spaces are fine. null when it isn't a possible day's total. */
export function parseSteps(text: string): number | null {
  const digits = text.replace(/[,\s]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const steps = Number(digits);
  return steps <= MAX_STEPS ? steps : null;
}

/** One row per day with a total, oldest first. */
export function buildStepsLogs(settings: readonly UserSetting[]): StepsLog[] {
  const out: StepsLog[] = [];
  for (const row of settings) {
    if (!row.id.startsWith(STEPS_SETTING_PREFIX)) continue;
    const date = row.id.slice(STEPS_SETTING_PREFIX.length);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const value = (row.value && typeof row.value === 'object' ? row.value : {}) as Partial<StepsPayload>;
    if (typeof value.steps !== 'number' || !Number.isInteger(value.steps) || value.steps < 0) continue;
    out.push({ date, steps: value.steps, updatedAt: value.updatedAt || row.editedAt });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Average of the logged days among the 7 ending on `date`; null when there are none. */
export function stepsAverage7d(logs: readonly StepsLog[], date: string): { avg: number; count: number } | null {
  const start = addDaysIso(date, -6);
  const week = logs.filter((l) => l.date >= start && l.date <= date);
  if (week.length === 0) return null;
  return { avg: Math.round(week.reduce((sum, l) => sum + l.steps, 0) / week.length), count: week.length };
}

/** A cleared day keeps its row with null, so other devices clear it too. */
export async function saveSteps(date: string, steps: number | null): Promise<void> {
  await putSetting(`${STEPS_SETTING_PREFIX}${date}`, { steps, updatedAt: new Date().toISOString() } satisfies StepsPayload);
}

export function useStepsLogs(): StepsLog[] | undefined {
  return useLiveQuery(
    async () => buildStepsLogs(await getDb().user_settings.where('id').startsWith(STEPS_SETTING_PREFIX).toArray()),
    [],
  );
}

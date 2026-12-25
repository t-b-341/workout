'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from './db';
import { loadSetting, putSetting } from './settings';
import type { StressLog, UserSetting } from './types';

/** One synced setting per local calendar day: `<prefix><date>` (task 020). */
export const KIDS_DAY_SETTING_PREFIX = 'workout:kidsday:v1:' as const;

export type KidsDayPayload = {
  /** null = answered, then cleared. */
  kidsDay: boolean | null;
  updatedAt: string;
};

type KidsDayRow = Pick<StressLog, 'date' | 'loggedAt' | 'kidsDay'>;

function kidsDayKey(date: string): string {
  return `${KIDS_DAY_SETTING_PREFIX}${date}`;
}

/**
 * The day's answer. The card's own answer wins, including a cleared one. Without it, use
 * check-in rows from before the card: any Yes makes it a kids day.
 */
export function resolveKidsDay(setting: unknown, rows: readonly KidsDayRow[]): KidsDayPayload {
  if (setting && typeof setting === 'object') {
    const o = setting as Partial<KidsDayPayload>;
    return {
      kidsDay: typeof o.kidsDay === 'boolean' ? o.kidsDay : null,
      updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : '',
    };
  }
  const answered = rows.filter((r) => r.kidsDay != null);
  if (answered.length === 0) return { kidsDay: null, updatedAt: '' };
  return {
    kidsDay: answered.some((r) => r.kidsDay === true),
    updatedAt: answered.map((r) => r.loggedAt).sort().at(-1) ?? '',
  };
}

/** A cleared day keeps its row with null, so other devices clear it too. */
export async function saveKidsDay(date: string, kidsDay: boolean | null): Promise<void> {
  await putSetting(kidsDayKey(date), {
    kidsDay,
    updatedAt: new Date().toISOString(),
  } satisfies KidsDayPayload);
}

export function useKidsDayForDate(date: string): KidsDayPayload | undefined {
  return useLiveQuery(async () => {
    const setting = await loadSetting(kidsDayKey(date));
    const rows = await getDb().stress_logs.where('date').equals(date).toArray();
    return resolveKidsDay(setting, rows);
  }, [date]);
}

export type KidsDayLogExport = { date: string; kidsDay: boolean; updatedAt: string };

/** One row per calendar day with an answer, Yes or No. */
export function buildKidsDayLogsExport(
  settings: readonly UserSetting[],
  stressLogs: readonly KidsDayRow[],
): KidsDayLogExport[] {
  const byDate = new Map<string, unknown>();
  for (const row of settings) {
    if (row.id.startsWith(KIDS_DAY_SETTING_PREFIX)) byDate.set(row.id.slice(KIDS_DAY_SETTING_PREFIX.length), row.value);
  }
  const rowsByDate = new Map<string, KidsDayRow[]>();
  for (const row of stressLogs) {
    if (row.kidsDay != null) rowsByDate.set(row.date, [...(rowsByDate.get(row.date) ?? []), row]);
  }
  const out: KidsDayLogExport[] = [];
  for (const date of new Set([...byDate.keys(), ...rowsByDate.keys()])) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const { kidsDay, updatedAt } = resolveKidsDay(byDate.get(date), rowsByDate.get(date) ?? []);
    if (kidsDay != null) out.push({ date, kidsDay, updatedAt: updatedAt || new Date(0).toISOString() });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { loadSetting, pickSetting, putSetting } from './settings';
import { isCarriedSettingId, WORKDAY_SETTING_PREFIX } from './settingsCarry';
import type { UserSetting } from './types';

export type WorkdayShift = 'am' | 'pm' | 'double' | 'off' | 'sunday';

export type WorkdayPayload = {
  shift: WorkdayShift | null;
  updatedAt: string;
};

function workdayKey(date: string): string {
  return `${WORKDAY_SETTING_PREFIX}${date}`;
}

export function normalizeWorkdayValue(v: unknown): WorkdayPayload {
  if (!v || typeof v !== 'object') return { shift: null, updatedAt: '' };
  const o = v as Partial<WorkdayPayload>;
  const raw = o.shift;
  const shift =
    raw === 'am' || raw === 'pm' || raw === 'double' || raw === 'off' || raw === 'sunday'
      ? raw
      : null;
  const updatedAt = typeof o.updatedAt === 'string' ? o.updatedAt : '';
  return { shift, updatedAt };
}

export function durationHrForShift(shift: WorkdayShift): number {
  switch (shift) {
    case 'am':
    case 'pm':
      return 6.5;
    case 'double':
      return 10.5;
    case 'sunday':
      return 8.5;
    case 'off':
      return 0;
    default:
      return 0;
  }
}

/** One setting per day. A cleared day keeps its row with a null shift, so other devices clear it too. */
export async function saveWorkday(date: string, shift: WorkdayShift | null): Promise<void> {
  await putSetting(workdayKey(date), {
    shift,
    updatedAt: new Date().toISOString(),
  } satisfies WorkdayPayload);
}

export function useWorkdayForDate(date: string): WorkdayPayload | undefined {
  return useLiveQuery(async () => normalizeWorkdayValue(await loadSetting(workdayKey(date))), [date]);
}

export type WorkdayLogExport = {
  date: string;
  shift: WorkdayShift;
  durationHr: number;
  updatedAt: string;
};

/** One row per calendar day with a non-null workday shift. */
export function buildWorkdayLogsExport(
  settings: UserSetting[],
): WorkdayLogExport[] {
  const out: WorkdayLogExport[] = [];
  const days = settings.filter((row) => row.id.startsWith(WORKDAY_SETTING_PREFIX));
  const dates = new Set(
    days.map(({ id }) => (isCarriedSettingId(id) ? id.slice(0, id.lastIndexOf('@')) : id).slice(WORKDAY_SETTING_PREFIX.length)),
  );
  for (const date of dates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const payload = normalizeWorkdayValue(pickSetting(days, workdayKey(date)));
    if (payload.shift == null) continue;
    out.push({
      date,
      shift: payload.shift,
      durationHr: durationHrForShift(payload.shift),
      updatedAt: payload.updatedAt || new Date(0).toISOString(),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

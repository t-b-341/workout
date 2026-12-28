'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from './db';
import { formatOn, parseProgramFormat, type FormatChange, type ProgramFormat } from './programFormat';
import { loadSettingGroup, putSettingItems, type SettingGroup } from './settings';
import { todayIso } from './time';
import {
  clearTodayPlanPreference,
  readTodayPlanPreference,
  todayPlanPreferenceIsForToday,
} from './todayPlanPreference';

/** One synced setting per date the format changed, so past days keep the format they had. */
export const PROGRAM_FORMAT_KEY = 'program:format:v1';

/** Oldest first. */
export function changesFromGroup({ items }: SettingGroup): FormatChange[] {
  return items
    .filter(({ item }) => /^\d{4}-\d{2}-\d{2}$/.test(item))
    .map(({ item, value }) => ({ from: item, value: parseProgramFormat(value) }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

export async function loadFormatChanges(): Promise<FormatChange[]> {
  return changesFromGroup(await loadSettingGroup(PROGRAM_FORMAT_KEY));
}

/** Undefined while loading. */
export function useFormatChanges(): FormatChange[] | undefined {
  return useLiveQuery(loadFormatChanges, []);
}

let lastWrite: Promise<unknown> = Promise.resolve();

/** Changes read the saved format first, so they run one at a time: quick taps can't overwrite each other. */
export function updateProgramFormat(change: (f: ProgramFormat) => ProgramFormat): Promise<void> {
  const run = lastWrite.then(async () => {
    const today = todayIso();
    const next = change(formatOn(await loadFormatChanges(), today));
    await putSettingItems(PROGRAM_FORMAT_KEY, { [today]: next });
    await dropUnstartedPick();
  });
  lastWrite = run.catch(() => undefined);
  return run;
}

/** Today's saved pick would hide the new format's suggestion, unless that workout is already under way. */
async function dropUnstartedPick(): Promise<void> {
  const pick = readTodayPlanPreference();
  if (!todayPlanPreferenceIsForToday(pick)) return;
  const session = await getDb().session_logs.get(`${pick.date}-${pick.templateId}`);
  if (!session?.startedAt) clearTodayPlanPreference();
}

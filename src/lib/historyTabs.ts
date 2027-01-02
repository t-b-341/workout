'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { groupIds, loadSettingGroup, putSettingItems, toggleSettingId } from './settings';
import { SETTING_KEYS } from './settingsCarry';

/** History categories, in tab order. */
export const HISTORY_TABS = [
  { id: 'sessions', label: 'Sessions' },
  { id: 'trends', label: 'Trends' },
  { id: 'types', label: 'Types' },
  { id: 'weeks', label: 'Weeks' },
  { id: 'prs', label: 'PRs' },
  { id: 'goals', label: 'Goals' },
  { id: 'muscle', label: 'Muscle' },
  { id: 'bodyweight', label: 'BW' },
  { id: 'measurements', label: 'Measure' },
  { id: 'diet', label: 'Diet' },
  { id: 'supplements', label: 'Supplements' },
  { id: 'caffeine', label: 'Caffeine' },
  { id: 'bonk', label: 'Bonk' },
  { id: 'hydration', label: 'Hydration' },
  { id: 'injuries', label: 'Injuries' },
  { id: 'hrv', label: 'HRV' },
  { id: 'balance', label: 'Strength Balance' },
] as const;

export type HistoryTabDef = (typeof HISTORY_TABS)[number];
export type HistoryTab = HistoryTabDef['id'];

/** The tabs to show. Never empty: two devices can hide the last ones between them, so Sessions stays. */
export function visibleHistoryTabs(hidden: readonly string[]): HistoryTabDef[] {
  const visible = HISTORY_TABS.filter((t) => !hidden.includes(t.id));
  return visible.length > 0 ? visible : [HISTORY_TABS[0]];
}

/** The tab asked for in the address, or the first one shown if it's hidden or unknown. */
export function historyTabFrom(raw: string | null, visible: readonly HistoryTabDef[]): HistoryTab {
  return (visible.find((t) => t.id === raw) ?? visible[0] ?? HISTORY_TABS[0]).id;
}

async function getHiddenHistoryTabs(): Promise<string[]> {
  return groupIds(await loadSettingGroup(SETTING_KEYS.hiddenHistoryTabs));
}

export async function toggleHistoryTabHidden(id: HistoryTab): Promise<void> {
  await toggleSettingId(SETTING_KEYS.hiddenHistoryTabs, id);
}

export async function showAllHistoryTabs(): Promise<void> {
  const hidden = await getHiddenHistoryTabs();
  await putSettingItems(SETTING_KEYS.hiddenHistoryTabs, Object.fromEntries(hidden.map((id) => [id, false])));
}

/** Undefined while loading, so hidden tabs don't flash before the setting is known. */
export function useHiddenHistoryTabs(): string[] | undefined {
  return useLiveQuery(getHiddenHistoryTabs, []);
}

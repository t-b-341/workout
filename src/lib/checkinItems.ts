'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { groupIds, loadSettingGroup, toggleSettingId } from './settings';
import { SETTING_KEYS } from './settingsCarry';

/** Everything on Daily Check-In that can be hidden there, in page order. Today never reads this. */
export const CHECKIN_GROUPS = [
  {
    title: 'Top',
    items: [
      { id: 'score', label: 'Daily recovery score' },
      { id: 'recommendations', label: "Today's recommendations" },
    ],
  },
  {
    title: 'Morning',
    items: [
      { id: 'sleep', label: 'Sleep' },
      { id: 'nap', label: 'Nap' },
      { id: 'hrv', label: 'Morning HRV' },
      { id: 'reflection', label: 'Morning reflection' },
    ],
  },
  {
    title: 'Intake',
    items: [
      { id: 'ate', label: 'Did you eat?' },
      { id: 'hydration', label: 'Hydration' },
      { id: 'nutrition', label: 'Nutrition & macros' },
      { id: 'supplements', label: 'Supplements yesterday' },
      { id: 'macro', label: 'Macro trend hint' },
    ],
  },
  {
    title: 'Mind',
    items: [
      { id: 'notes', label: "Day's notes" },
      { id: 'stress', label: 'Stress check' },
      { id: 'mindfulness', label: 'Meditation / mindfulness' },
      { id: 'relationship', label: 'Relationship' },
    ],
  },
  {
    title: 'Body',
    items: [
      { id: 'bodyweight', label: 'Bodyweight' },
      { id: 'measurements', label: 'Body measurements' },
      { id: 'weekly', label: 'Weekly tracking reminder' },
      { id: 'lastLogged', label: 'Last logged' },
      { id: 'injuries', label: 'Current injuries & body state' },
    ],
  },
] as const;

type CheckinGroupDef = (typeof CHECKIN_GROUPS)[number];
export type CheckinGroupTitle = CheckinGroupDef['title'];
export type CheckinItemId = CheckinGroupDef['items'][number]['id'];

async function getHiddenCheckinItems(): Promise<string[]> {
  return groupIds(await loadSettingGroup(SETTING_KEYS.hiddenCheckinItems));
}

export async function toggleCheckinItemHidden(id: CheckinItemId): Promise<void> {
  await toggleSettingId(SETTING_KEYS.hiddenCheckinItems, id);
}

/** Undefined while loading, so hidden items don't flash before the setting is known. */
export function useHiddenCheckinItems(): string[] | undefined {
  return useLiveQuery(getHiddenCheckinItems, []);
}

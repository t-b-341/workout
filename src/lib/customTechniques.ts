'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import type { DetailedArt } from './martialArts';
import { groupIds, loadSettingGroup, putSettingItems } from './settings';
import { SETTING_KEYS } from './settingsCarry';

const KEYS: Record<DetailedArt, string> = {
  bjj: SETTING_KEYS.customBjjTechniques,
  wrestling: SETTING_KEYS.customWrestlingTechniques,
};

/** Positions or techniques typed in by the user, in the order they were added. */
export function useCustomTechniques(art: DetailedArt): string[] {
  return useLiveQuery(async () => groupIds(await loadSettingGroup(KEYS[art])), [art]) ?? [];
}

/** Adds one to the buttons, or takes it off. Classes that used it keep it. */
export async function setCustomTechnique(art: DetailedArt, name: string, on: boolean): Promise<void> {
  await putSettingItems(KEYS[art], { [name]: on });
}

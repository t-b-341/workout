'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { groupIds, loadSetting, loadSettingGroup, putSetting, toggleSettingId } from './settings';
import { SETTING_KEYS } from './settingsCarry';
import type { QuickSessionTier } from './types';

export async function getHidePrescribed(): Promise<boolean> {
  return (await loadSetting(SETTING_KEYS.hidePrescribed)) === true;
}

export async function setHidePrescribed(value: boolean): Promise<void> {
  await putSetting(SETTING_KEYS.hidePrescribed, value);
}

export function useHidePrescribed(): boolean {
  return useLiveQuery(getHidePrescribed, []) ?? false;
}

/** Whether finishing planned work may raise saved weights. Off unless turned on. */
export async function getAutoRaise(): Promise<boolean> {
  return (await loadSetting(SETTING_KEYS.autoRaise)) === true;
}

export async function setAutoRaise(value: boolean): Promise<void> {
  await putSetting(SETTING_KEYS.autoRaise, value);
}

/** Undefined while loading. */
export function useAutoRaise(): boolean | undefined {
  return useLiveQuery(getAutoRaise, []);
}

export async function getDisabledTemplateIds(): Promise<string[]> {
  return groupIds(await loadSettingGroup(SETTING_KEYS.disabledTemplates));
}

export async function toggleTemplateDisabled(id: string): Promise<void> {
  await toggleSettingId(SETTING_KEYS.disabledTemplates, id);
}

export function useDisabledTemplateIds(): string[] {
  return useLiveQuery(getDisabledTemplateIds, []) ?? [];
}

async function getDisabledMeasureFields(): Promise<string[]> {
  return groupIds(await loadSettingGroup(SETTING_KEYS.disabledMeasureFields));
}

export async function toggleMeasureFieldDisabled(field: string): Promise<void> {
  await toggleSettingId(SETTING_KEYS.disabledMeasureFields, field);
}

export function useDisabledMeasureFields(): string[] {
  return useLiveQuery(getDisabledMeasureFields, []) ?? [];
}

/** Quick Session lengths that can be hidden. Quick/Custom (`coffee`) always shows. */
export const OPTIONAL_QUICK_TIERS = ['top_set', 'full'] as const satisfies readonly QuickSessionTier[];

/** Quick Session options stored in the hidden list. Martial arts logs classes, so it isn't a workout length. */
export type QuickSessionOption = QuickSessionTier | 'martial_arts';

async function getDisabledQuickTiers(): Promise<QuickSessionOption[]> {
  return groupIds(await loadSettingGroup(SETTING_KEYS.disabledQuickTiers)) as QuickSessionOption[];
}

export async function toggleQuickTierDisabled(tier: QuickSessionOption): Promise<void> {
  await toggleSettingId(SETTING_KEYS.disabledQuickTiers, tier);
}

/** Undefined while loading, so the length picker doesn't flash before the setting is known. */
export function useDisabledQuickTiers(): QuickSessionOption[] | undefined {
  return useLiveQuery(getDisabledQuickTiers, []);
}

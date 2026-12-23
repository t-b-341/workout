'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from './db';
import type { QuickSessionTier } from './types';

const HIDE_PRESCRIBED_KEY = 'today:hidePrescribed:v1';

export async function getHidePrescribed(): Promise<boolean> {
  const row = await getDb().meta.get(HIDE_PRESCRIBED_KEY);
  return row?.value === true;
}

export async function setHidePrescribed(value: boolean): Promise<void> {
  await getDb().meta.put({ key: HIDE_PRESCRIBED_KEY, value });
}

export function useHidePrescribed(): boolean {
  return useLiveQuery(
    async () => (await getDb().meta.get(HIDE_PRESCRIBED_KEY))?.value === true,
    [],
  ) ?? false;
}

const AUTO_RAISE_KEY = 'progression:autoRaise:v1';

/** Whether finishing planned work may raise saved weights. Off unless turned on. */
export async function getAutoRaise(): Promise<boolean> {
  return (await getDb().meta.get(AUTO_RAISE_KEY))?.value === true;
}

export async function setAutoRaise(value: boolean): Promise<void> {
  await getDb().meta.put({ key: AUTO_RAISE_KEY, value });
}

/** Undefined while loading. */
export function useAutoRaise(): boolean | undefined {
  return useLiveQuery(getAutoRaise, []);
}

const DISABLED_TEMPLATES_KEY = 'today:disabledTemplates:v1';

export async function getDisabledTemplateIds(): Promise<string[]> {
  const row = await getDb().meta.get(DISABLED_TEMPLATES_KEY);
  return Array.isArray(row?.value) ? (row.value as string[]) : [];
}

export async function setDisabledTemplateIds(ids: string[]): Promise<void> {
  await getDb().meta.put({ key: DISABLED_TEMPLATES_KEY, value: ids });
}

export async function toggleTemplateDisabled(id: string): Promise<void> {
  const current = await getDisabledTemplateIds();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  await setDisabledTemplateIds(next);
}

export function useDisabledTemplateIds(): string[] {
  return useLiveQuery(async () => {
    const row = await getDb().meta.get(DISABLED_TEMPLATES_KEY);
    return Array.isArray(row?.value) ? (row.value as string[]) : [];
  }, []) ?? [];
}

const DISABLED_MEASURE_FIELDS_KEY = 'measure:disabledFields:v1';

export async function getDisabledMeasureFields(): Promise<string[]> {
  const row = await getDb().meta.get(DISABLED_MEASURE_FIELDS_KEY);
  return Array.isArray(row?.value) ? (row.value as string[]) : [];
}

export async function setDisabledMeasureFields(fields: string[]): Promise<void> {
  await getDb().meta.put({ key: DISABLED_MEASURE_FIELDS_KEY, value: fields });
}

export async function toggleMeasureFieldDisabled(field: string): Promise<void> {
  const current = await getDisabledMeasureFields();
  const next = current.includes(field)
    ? current.filter((x) => x !== field)
    : [...current, field];
  await setDisabledMeasureFields(next);
}

export function useDisabledMeasureFields(): string[] {
  return useLiveQuery(async () => {
    const row = await getDb().meta.get(DISABLED_MEASURE_FIELDS_KEY);
    return Array.isArray(row?.value) ? (row.value as string[]) : [];
  }, []) ?? [];
}

/** Quick Session lengths that can be hidden. Quick/Custom (`coffee`) always shows. */
export const OPTIONAL_QUICK_TIERS = ['top_set', 'full'] as const satisfies readonly QuickSessionTier[];

const DISABLED_QUICK_TIERS_KEY = 'quick:disabledTiers:v1';

async function getDisabledQuickTiers(): Promise<QuickSessionTier[]> {
  const row = await getDb().meta.get(DISABLED_QUICK_TIERS_KEY);
  return Array.isArray(row?.value) ? (row.value as QuickSessionTier[]) : [];
}

export async function toggleQuickTierDisabled(tier: QuickSessionTier): Promise<void> {
  const current = await getDisabledQuickTiers();
  const next = current.includes(tier) ? current.filter((t) => t !== tier) : [...current, tier];
  await getDb().meta.put({ key: DISABLED_QUICK_TIERS_KEY, value: next });
}

/** Undefined while loading, so the length picker doesn't flash before the setting is known. */
export function useDisabledQuickTiers(): QuickSessionTier[] | undefined {
  return useLiveQuery(getDisabledQuickTiers, []);
}

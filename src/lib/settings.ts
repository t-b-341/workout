'use client';

import { getDb } from './db';
import { carriedSettingId, isCarriedSettingId } from './settingsCarry';
import { flushDirty, localUpsert } from './sync';
import type { UserSetting } from './types';

/**
 * Settings that follow the user across devices (`user_settings`). Values that
 * belong to one device stay in `meta` or `localStorage`.
 *
 * Never delete a row: another device would keep its copy. Write an "off" value.
 */

/** Edited value, else the phone's from before settings synced, else the PC's. */
export function pickSetting(rows: UserSetting[], key: string): unknown {
  return pickCandidate(rows, [key, carriedSettingId(key, 'phone'), carriedSettingId(key, 'pc')]);
}

function pickCandidate(rows: UserSetting[], ids: string[]): unknown {
  for (const id of ids) {
    const row = rows.find((r) => r.id === id);
    if (row) return row.value;
  }
  return undefined;
}

export type SettingItem = { item: string; value: unknown };

/**
 * A setting stored one row per item or field, so two devices changing different
 * ones don't overwrite each other. `base` is the whole value from before
 * settings synced; `items` are the changes since, oldest first.
 */
export type SettingGroup = { base: unknown; items: SettingItem[] };

export function pickSettingGroup(rows: UserSetting[], key: string): SettingGroup {
  const prefix = `${key}:`;
  return {
    base: pickCandidate(rows, [carriedSettingId(key, 'phone'), carriedSettingId(key, 'pc')]),
    items: rows
      .filter((r) => r.id.startsWith(prefix) && !isCarriedSettingId(r.id))
      .sort((a, b) => Date.parse(a.editedAt) - Date.parse(b.editedAt) || a.id.localeCompare(b.id))
      .map((r) => ({ item: r.id.slice(prefix.length), value: r.value })),
  };
}

/** Ids switched on: the base list in its order, then later additions in the order they were added. */
export function groupIds({ base, items }: SettingGroup): string[] {
  const ids = new Set(
    Array.isArray(base) ? base.filter((x): x is string => typeof x === 'string' && x.length > 0) : [],
  );
  for (const { item, value } of items) {
    ids.delete(item);
    if (value === true) ids.add(item);
  }
  return [...ids];
}

/** The base object with later field changes on top. */
export function groupFields({ base, items }: SettingGroup): Record<string, unknown> {
  return {
    ...(base && typeof base === 'object' ? base : {}),
    ...Object.fromEntries(items.map(({ item, value }) => [item, value])),
  };
}

export async function loadSetting(key: string): Promise<unknown> {
  const ids = [key, carriedSettingId(key, 'phone'), carriedSettingId(key, 'pc')];
  return pickSetting(await getDb().user_settings.where('id').anyOf(ids).toArray(), key);
}

export async function loadSettingGroup(key: string): Promise<SettingGroup> {
  return pickSettingGroup(await getDb().user_settings.where('id').startsWith(key).toArray(), key);
}

/** Now, but always after the value being replaced, even if this device's clock is behind. */
export function nextEditedAt(previous: string | undefined, nowMs: number): string {
  const prev = previous ? Date.parse(previous) : NaN;
  return new Date(Number.isNaN(prev) ? nowMs : Math.max(nowMs, prev + 1)).toISOString();
}

async function write(id: string, value: unknown): Promise<void> {
  const previous = await getDb().user_settings.get(id);
  await localUpsert('user_settings', {
    id,
    value,
    editedAt: nextEditedAt(previous?.editedAt, Date.now()),
  } satisfies UserSetting);
}

/** Saves here at once and uploads in the background. */
export async function putSetting(key: string, value: unknown): Promise<void> {
  await write(key, value);
  void flushDirty().catch(() => {});
}

export async function putSettingItems(key: string, values: Record<string, unknown>): Promise<void> {
  for (const [item, value] of Object.entries(values)) await write(`${key}:${item}`, value);
  void flushDirty().catch(() => {});
}

export async function toggleSettingId(key: string, id: string): Promise<void> {
  const on = groupIds(await loadSettingGroup(key)).includes(id);
  await putSettingItems(key, { [id]: !on });
}

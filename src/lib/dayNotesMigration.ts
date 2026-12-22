import type { DayNote } from './types';

/** Before Dexie v40, notes lived in `meta` under this prefix and never synced. */
export const LEGACY_DAY_NOTES_META_PREFIX = 'workout:dayNotes:v1:';

export function dayNoteId(date: string): string {
  return `day-note-${date}`;
}

export function legacyDayNotesFromMeta(rows: { key: string; value: unknown }[]): DayNote[] {
  const notes: DayNote[] = [];
  for (const { key, value } of rows) {
    if (!key.startsWith(LEGACY_DAY_NOTES_META_PREFIX)) continue;
    const { text, updatedAt } = (value ?? {}) as { text?: unknown; updatedAt?: unknown };
    if (typeof text !== 'string' || text.length === 0) continue;
    const date = key.slice(LEGACY_DAY_NOTES_META_PREFIX.length);
    notes.push({
      id: dayNoteId(date),
      date,
      text,
      updatedAt: typeof updatedAt === 'string' ? updatedAt : `${date}T12:00:00.000Z`,
    });
  }
  return notes;
}

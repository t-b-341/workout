'use client';

import { dayNoteId } from './dayNotesMigration';
import { getDb } from './db';
import { localDelete, localUpsert } from './sync';

const DAY_NOTES_MAX_CHARS = 2000;

/** Persist a trimmed note for one calendar day; an empty note deletes the row. */
export async function saveDayNotes(date: string, rawText: string): Promise<void> {
  const text = rawText.replace(/\r\n/g, '\n').trimEnd().slice(0, DAY_NOTES_MAX_CHARS);
  const id = dayNoteId(date);
  const existing = await getDb().day_notes.get(id);
  if (text === (existing?.text ?? '')) return;
  if (text.length === 0) {
    await localDelete('day_notes', id);
    return;
  }
  await localUpsert('day_notes', { id, date, text, updatedAt: new Date().toISOString() });
}

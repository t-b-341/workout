import { describe, expect, it } from 'vitest';
import { legacyDayNotesFromMeta } from '@/lib/dayNotesMigration';

describe('legacyDayNotesFromMeta', () => {
  it('converts saved notes and skips other keys and empty text', () => {
    expect(
      legacyDayNotesFromMeta([
        { key: 'workout:dayNotes:v1:2026-11-09', value: { text: 'Slept badly', updatedAt: '2026-11-09T16:00:00.000Z' } },
        { key: 'workout:dayNotes:v1:2026-11-10', value: { text: '' } },
        { key: 'recovery:prefs', value: { text: 'no' } },
      ]),
    ).toEqual([
      { id: 'day-note-2026-11-09', date: '2026-11-09', text: 'Slept badly', updatedAt: '2026-11-09T16:00:00.000Z' },
    ]);
  });
});

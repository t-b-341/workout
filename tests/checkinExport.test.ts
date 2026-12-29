import { describe, expect, it } from 'vitest';
import { summarizeStressDay, toExportedReadinessLog, toExportedStressLog } from '@/lib/exportLocalDump';
import { buildExportSchemaDocumentation } from '@/lib/exportModelSchema';
import type { ReadinessLog, StressLog } from '@/lib/types';

const oldStress: StressLog = {
  id: 'st-old',
  date: '2026-11-01',
  loggedAt: '2026-11-01T14:00:00.000Z',
  rating: 3,
  kidsDay: true,
};

const newStress: StressLog = {
  id: 'st-new',
  date: '2026-12-20',
  loggedAt: '2026-12-20T14:10:00.000Z',
  mood: 4,
  energy: 2,
  focus: 2,
  mentalQuickness: 5,
  irritability: 4,
  anxiety: 3,
  hunger: 5,
  schoolLoad: 2,
  sleepHours: 6.5,
  tags: ['school', 'kids'],
  kidsDay: true,
};

const readiness: ReadinessLog = {
  id: 'r1',
  sessionLogId: 's1',
  date: '2026-12-20',
  sleepHours: 7,
  soreness: 2,
  motivation: 4,
  createdAt: '2026-12-20T14:15:00.000Z',
};

describe('check-in fields in the JSON export', () => {
  it('includes the new fields on a new check-in row', () => {
    expect(toExportedStressLog(newStress)).toEqual({
      ...newStress,
      rating: null,
      mood: 4,
      energy: 2,
      focus: 2,
      mentalQuickness: 5,
      irritability: 4,
      anxiety: 3,
      hunger: 5,
      schoolLoad: 2,
      sleepHours: 6.5,
      tags: ['school', 'kids'],
    });
  });

  it('exports old stress-only rows with the new fields as null and old fields intact', () => {
    expect(toExportedStressLog(oldStress)).toEqual({
      ...oldStress,
      mood: null,
      energy: null,
      focus: null,
      mentalQuickness: null,
      irritability: null,
      anxiety: null,
      hunger: null,
      schoolLoad: null,
      sleepHours: null,
      tags: null,
    });
  });

  it('exports painSite on readiness rows, null when absent', () => {
    expect(toExportedReadinessLog({ ...readiness, painSite: 'knee-L' }).painSite).toBe('knee-L');
    expect(toExportedReadinessLog(readiness).painSite).toBeNull();
  });

  it('summarizes a day from the rows with a stress rating, and counts every check-in', () => {
    expect(summarizeStressDay('2026-12-20', [newStress, { ...oldStress, rating: 4 }, { ...oldStress, rating: 1 }], false)).toMatchObject({
      avgRating: 2.5, minRating: 1, maxRating: 4, checkInCount: 3, highStress: true,
    });
    expect(summarizeStressDay('2026-12-20', [newStress], true)).toEqual({
      date: '2026-12-20', avgRating: null, minRating: null, maxRating: null, checkInCount: 1, workDay: false, kidsDay: true, highStress: false,
    });
  });

  it('documents the new fields in the export schema', () => {
    const doc = buildExportSchemaDocumentation();
    for (const f of ['mood', 'energy', 'focus', 'mentalQuickness', 'irritability', 'anxiety', 'hunger', 'schoolLoad', 'sleepHours', 'tags']) {
      expect(doc.stress_logs?.fields[f]).toBeDefined();
    }
    expect(doc.readiness_logs?.fields.painSite).toBeDefined();
  });
});

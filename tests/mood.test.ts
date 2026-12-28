import { describe, expect, it } from 'vitest';
import { buildWeeklyMood, dayMood } from '@/lib/mood';
import type { RelationshipCheckin, StressLog } from '@/lib/types';

const checkin = (date: string, mood?: StressLog['mood']): StressLog => ({
  id: `${date}-${mood}`,
  date,
  loggedAt: `${date}T12:00:00.000Z`,
  rating: 3,
  ...(mood != null ? { mood } : {}),
});

const legacy = (moodState?: number, anxietyLevel?: number) =>
  ({ id: 'rel', date: '2026-11-09', moodState, anxietyLevel }) as RelationshipCheckin;

describe('dayMood', () => {
  it('averages the check-ins that have a mood and skips stress-only rows', () => {
    expect(dayMood([checkin('2026-11-09', 2), checkin('2026-11-09'), checkin('2026-11-09', 4)])).toEqual({
      mood: 3,
      anxiety: null,
    });
  });

  it('averages anxiety from the check-ins that have it', () => {
    const rows = [{ ...checkin('2026-11-09', 3), anxiety: 5 }, { ...checkin('2026-11-09', 3), anxiety: 4 }, checkin('2026-11-09', 3)] as StressLog[];
    expect(dayMood(rows)).toEqual({ mood: 3, anxiety: 4.5 });
  });

  it('falls back to the mood stored on an older relationship check-in', () => {
    expect(dayMood([checkin('2026-11-09')], legacy(2, 5))).toEqual({ mood: 2, anxiety: 5 });
  });

  it('prefers check-in mood over the older relationship value', () => {
    expect(dayMood([checkin('2026-11-09', 5)], legacy(1, 5))).toEqual({ mood: 5, anxiety: null });
  });

  it('is null when no mood was logged', () => {
    expect(dayMood([checkin('2026-11-09')], legacy())).toBeNull();
  });
});

describe('buildWeeklyMood', () => {
  it('weights each day once, skips stress-only days, and lists newest week first', () => {
    expect(
      buildWeeklyMood([
        checkin('2026-11-09', 1),
        checkin('2026-11-09', 3),
        checkin('2026-11-10', 4),
        checkin('2026-11-11'),
        checkin('2026-11-16', 5),
        checkin('2026-11-24'),
      ]),
    ).toEqual([
      { week: '2026-W47', avgMood: 5 },
      { week: '2026-W46', avgMood: 3 },
    ]);
  });
});

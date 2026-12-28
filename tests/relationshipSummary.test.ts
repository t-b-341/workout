import { describe, expect, it } from 'vitest';
import {
  buildRelationshipWeeklySummaries,
  exportRelationshipCheckins,
  relationshipRowSummary,
} from '@/lib/relationshipSummary';
import type { RelationshipCheckin, StressLog } from '@/lib/types';

const checkin = (date: string, over: Partial<RelationshipCheckin> = {}) =>
  ({ id: `rel-${date}`, userId: 'u', date, ...over }) as RelationshipCheckin;
const mood = (date: string, rating: StressLog['mood']): StressLog => ({
  id: `c-${date}-${rating}`, date, loggedAt: `${date}T12:00:00.000Z`, rating: 3, mood: rating,
});

describe('relationship summaries', () => {
  it('leaves an unanswered connection out of the weekly average', () => {
    const [week] = buildRelationshipWeeklySummaries(
      [checkin('2026-11-09', { connectionRating: 5 }), checkin('2026-11-10')], [],
    );
    expect(week).toMatchObject({ weekStart: '2026-11-09', daysLogged: 2, avgConnectionRating: 5 });
  });

  it('takes mood context from same-day check-ins', () => {
    const rows = [
      checkin('2026-11-09', { connectionRating: 1 }),
      checkin('2026-11-10', { connectionRating: 5 }),
      checkin('2026-11-11', { connectionRating: 3, moodState: 3, anxietyLevel: 4 }),
    ];
    const moods = [mood('2026-11-09', 1), mood('2026-11-10', 4)];
    expect(buildRelationshipWeeklySummaries(rows, moods)[0]).toMatchObject({
      avgConnectionRating: 3, avgMoodAdjustedConnection: 4, lowMoodDays: 1, highAnxietyDays: 1,
    });
    expect(exportRelationshipCheckins(rows, moods).map((r) => r.moodContextNote)).toEqual([
      'low-mood-day', null, 'high-anxiety-day',
    ]);
  });

  it('marks a high-anxiety day from a same-day check-in', () => {
    const rows = [checkin('2026-11-09', { connectionRating: 3 })];
    const logs: StressLog[] = [{ ...mood('2026-11-09', 3), anxiety: 4 }];
    expect(exportRelationshipCheckins(rows, logs)[0].moodContextNote).toBe('high-anxiety-day');
    expect(buildRelationshipWeeklySummaries(rows, logs)[0].highAnxietyDays).toBe(1);
  });

  it('still reads mood saved on older check-ins', () => {
    const rows = [checkin('2026-11-09', { moodState: 2, anxietyLevel: 1, connectionRating: 3 })];
    expect(exportRelationshipCheckins(rows, [])[0]).toMatchObject({
      moodContextFlag: true, moodContextNote: 'low-mood-day',
    });
  });

  it('does not invent a connection rating in the row summary', () => {
    expect(relationshipRowSummary(undefined)).toBe('Not logged');
    expect(relationshipRowSummary(checkin('2026-11-09'))).toBe('Logged');
    expect(relationshipRowSummary(checkin('2026-11-09', { connectionRating: 4 }))).toBe('connection 4/5');
  });
});

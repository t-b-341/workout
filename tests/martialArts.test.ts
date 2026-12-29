import { describe, expect, it } from 'vitest';
import { buildClassRows, classWeek, sortClassesNewestFirst } from '@/lib/martialArts';
import { fromRemote, toRemote } from '@/lib/syncCodec';
import type { MartialArtsLog } from '@/lib/types';

const row = (id: string, date: string, durationMin = 60): MartialArtsLog => ({
  id,
  date,
  discipline: 'bjj',
  durationMin,
  loggedAt: '2026-11-09T18:00:00.000Z',
});

describe('buildClassRows', () => {
  it('makes one row per picked class, each with its own minutes and notes', () => {
    let n = 0;
    const rows = buildClassRows(
      '2026-11-09',
      { muay_thai: { durationMin: 90, notes: ' pads ' }, wrestling: { durationMin: 60, notes: ' ' }, judo: undefined },
      'now',
      () => `id${++n}`,
    );
    expect(rows).toEqual([
      { id: 'id1', date: '2026-11-09', discipline: 'wrestling', durationMin: 60, loggedAt: 'now' },
      { id: 'id2', date: '2026-11-09', discipline: 'muay_thai', durationMin: 90, notes: 'pads', loggedAt: 'now' },
    ]);
  });
});

describe('classWeek', () => {
  it('totals this week only and keeps earlier classes apart', () => {
    const rows = sortClassesNewestFirst([row('a', '2026-11-08'), row('b', '2026-11-09'), row('c', '2026-11-10', 90)]);
    const week = classWeek(rows, '2026-11-09');
    expect(week.thisWeek.map((r) => r.id)).toEqual(['c', 'b']);
    expect(week.earlier.map((r) => r.id)).toEqual(['a']);
    expect(week.summary).toBe('2 classes · 150 min');
    expect(classWeek([row('b', '2026-11-09')], '2026-11-09').summary).toBe('1 class · 60 min');
  });
});

describe('sync', () => {
  it('round-trips a class', () => {
    const remote = toRemote(row('a', '2026-11-09'));
    expect(remote).toMatchObject({ duration_min: 60, discipline: 'bjj' });
    expect(fromRemote<MartialArtsLog>(remote)).toEqual(row('a', '2026-11-09'));
  });
});

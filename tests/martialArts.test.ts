import { describe, expect, it } from 'vitest';
import {
  buildClassRows,
  classPushPayload,
  classTitle,
  classWeek,
  cleanTechniqueName,
  sortClassesNewestFirst,
  techniqueTypesFor,
  toggleTechnique,
  toggleTechniqueType,
  workedOnLine,
} from '@/lib/martialArts';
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

describe('class details', () => {
  it('keeps the gi and techniques on BJJ and Wrestling only', () => {
    const entry = { durationMin: 60, notes: '', giStyle: 'nogi' as const, workedOn: [{ name: 'Mount', types: [] }] };
    const rows = buildClassRows('2026-11-09', { bjj: entry, wrestling: entry, judo: entry }, 'now', () => 'id');
    expect(rows.map((r) => [r.discipline, r.giStyle, r.workedOn?.length])).toEqual([
      ['wrestling', undefined, 1],
      ['judo', undefined, undefined],
      ['bjj', 'nogi', 1],
    ]);
    const [blank] = buildClassRows('2026-11-09', { bjj: { ...entry, workedOn: [] } }, 'now', () => 'id');
    expect(blank).not.toHaveProperty('workedOn');
  });

  it('lists picks in the order of the buttons, with added ones last', () => {
    let list = toggleTechnique('bjj', [], 'Worm guard');
    for (const name of ['Mount', 'Half guard']) list = toggleTechnique('bjj', list, name);
    list = toggleTechniqueType(list, 'Half guard', 'Passes');
    list = toggleTechniqueType(list, 'Half guard', 'Sweeps');
    expect(list).toEqual([
      { name: 'Half guard', types: ['Sweeps', 'Passes'] },
      { name: 'Mount', types: [] },
      { name: 'Worm guard', types: [] },
    ]);
    expect(toggleTechniqueType(list, 'Half guard', 'Sweeps')[0]).toEqual({ name: 'Half guard', types: ['Passes'] });
    expect(toggleTechnique('bjj', list, 'Mount').map((t) => t.name)).toEqual(['Half guard', 'Worm guard']);
  });

  it('offers types that fit the position, and all of them for an added one', () => {
    expect(techniqueTypesFor('Mount')).not.toContain('Sweeps');
    expect(techniqueTypesFor('Half guard')).toContain('Sweeps');
    expect(techniqueTypesFor('Worm guard')).toEqual(['Takedowns', 'Submissions', 'Sweeps', 'Passes', 'Transitions', 'Escapes']);
  });

  it('describes a class in one line', () => {
    const bjj: MartialArtsLog = {
      ...row('a', '2026-11-09'),
      giStyle: 'gi',
      workedOn: [{ name: 'Half guard', types: ['Sweeps', 'Passes'] }, { name: 'Mount', types: [] }],
    };
    expect(classTitle(bjj)).toBe('BJJ (Gi)');
    expect(workedOnLine(bjj)).toBe('Half guard: Sweeps, Passes · Mount');
    expect(classTitle(row('a', '2026-11-09'))).toBe('BJJ');
    expect(workedOnLine(row('a', '2026-11-09'))).toBe('');
  });

  it('tidies a typed name and reuses a button that already exists', () => {
    expect(cleanTechniqueName('  knee   tap ', ['Single leg'])).toBe('knee tap');
    expect(cleanTechniqueName('SINGLE leg', ['Single leg'])).toBe('Single leg');
    expect(cleanTechniqueName('   ', [])).toBe('');
    expect(cleanTechniqueName('x'.repeat(90), [])).toHaveLength(40);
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

  it('round-trips details, and sends cleared ones as null so the server drops them', () => {
    const detailed: MartialArtsLog = { ...row('a', '2026-11-09'), giStyle: 'gi', workedOn: [{ name: 'Mount', types: ['Escapes'] }] };
    const remote = classPushPayload(detailed);
    expect(remote).toMatchObject({ gi_style: 'gi', worked_on: [{ name: 'Mount', types: ['Escapes'] }], notes: null });
    expect(fromRemote<MartialArtsLog>(remote)).toEqual(detailed);
    const cleared = classPushPayload({ ...detailed, giStyle: undefined, workedOn: undefined });
    expect(cleared).toMatchObject({ gi_style: null, worked_on: null });
  });
});

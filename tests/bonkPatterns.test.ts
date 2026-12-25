import { describe, expect, it } from 'vitest';
import { buildBonkPatterns, classifyBonkDays, type BonkPatternsInput } from '@/lib/bonkPatterns';
import { addDaysIso } from '@/lib/time';
import { eveningTimeToIso } from '@/lib/bonkCheckin';
import type { BonkCheckin, BonkDrink, SessionLog, SleepLog, StressLog } from '@/lib/types';

const local = (date: string, time: string) => new Date(`${date}T${time}:00`).toISOString();

const entry = (date: string, drank: boolean, time = '21:00', extra: Partial<BonkCheckin> = {}): BonkCheckin => ({
  id: `${date}-${time}`,
  date,
  loggedAt: local(date, time),
  desire: 3,
  drank,
  ...(drank ? { drinks: 2 } : {}),
  ...extra,
});
const tap = (date: string, time: string): BonkDrink => ({ id: `d-${date}-${time}`, date, loggedAt: eveningTimeToIso(date, time) });
const sleep = (date: string, sleepHours: number): SleepLog => ({ id: `s-${date}`, date, sleepHours, sleepQuality: 3 });
const checkin = (date: string, extra: Partial<StressLog>): StressLog => ({
  id: `c-${date}-${extra.mood ?? ''}`, date, loggedAt: local(date, '10:00'), rating: 3, ...extra,
});
const patterns = (input: Partial<BonkPatternsInput>) =>
  buildBonkPatterns({ today: '2026-12-20', entries: [], drinks: [], sleep: [], checkins: [], sessions: [], workDates: [], ...input });

/** `n` days ending 2026-12-10, so a month end can be crossed. */
const days = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDaysIso(start, i * 2));

describe('classifyBonkDays', () => {
  it('leaves a noon No unknown, but counts one from 8pm', () => {
    const map = classifyBonkDays([entry('2026-12-01', false, '12:00'), entry('2026-12-02', false, '20:00'), entry('2026-12-03', false, '19:59')]);
    expect(map.get('2026-12-01')).toBeUndefined();
    expect(map.get('2026-12-02')).toEqual({ drank: false, drinks: 0 });
    expect(map.get('2026-12-03')).toBeUndefined();
  });

  it('counts a No logged the next morning for last night', () => {
    const late = entry('2026-12-01', false, '21:00', { loggedAt: local('2026-12-02', '08:00') });
    expect(classifyBonkDays([late]).get('2026-12-01')).toEqual({ drank: false, drinks: 0 });
  });

  it('adds up drinks across a day, and any Yes wins', () => {
    const map = classifyBonkDays([
      entry('2026-12-01', true, '18:00', { drinks: 1 }),
      entry('2026-12-01', true, '20:00', { drinks: 2 }),
      entry('2026-12-01', false, '22:00'),
    ]);
    expect(map.get('2026-12-01')).toEqual({ drank: true, drinks: 3 });
  });
});

describe('tapped drinks', () => {
  it('make a drinking day on their own, and beat a No', () => {
    expect(classifyBonkDays([], [tap('2026-12-01', '20:00')]).get('2026-12-01')).toEqual({ drank: true, drinks: 1 });
    expect(classifyBonkDays([entry('2026-12-01', false)], [tap('2026-12-01', '22:00')]).get('2026-12-01')).toEqual({ drank: true, drinks: 1 });
  });

  it('are not added to drinks on check-ins: the higher total counts', () => {
    const three = ['20:00', '21:00', '22:00'].map((t) => tap('2026-12-01', t));
    const total = (drinks: number) => classifyBonkDays([entry('2026-12-01', true, '23:00', { drinks })], three).get('2026-12-01')?.drinks;
    expect(total(3)).toBe(3);
    expect(total(2)).toBe(3);
    expect(total(5)).toBe(5);
  });

  it('give drinks per drinking day and usual first and last times, across midnight', () => {
    const ds = days('2026-12-01', 5);
    const drinks = ds.flatMap((d, i) => [tap(d, `19:${i}0`), tap(d, i < 3 ? '00:30' : '23:00')]);
    const p = patterns({ drinks });
    expect(p.drinksPerDrinkingDay).toBe(2);
    expect(p.usualFirstDrink).toBe('7:20pm');
    expect(p.usualLastDrink).toBe('12:30am');
  });

  it('use the last drink time from a check-in too, and need 5 days', () => {
    const ds = days('2026-12-01', 5);
    const entries = ds.map((d) => entry(d, true, '23:30', { lastDrinkAt: eveningTimeToIso(d, '23:00') }));
    expect(patterns({ entries })).toMatchObject({ usualFirstDrink: null, usualLastDrink: '11:00pm' });
    expect(patterns({ entries: entries.slice(1) })).toMatchObject({ drinksPerDrinkingDay: null, usualLastDrink: null });
  });
});

describe('buildBonkPatterns comparisons', () => {
  const drinkDays = days('2026-11-22', 5); // 22, 24, 26, 28, 30 Nov: the last one's next day is 1 Dec
  const dryDays = days('2026-12-02', 5);
  const entries = [...drinkDays.map((d) => entry(d, true)), ...dryDays.map((d) => entry(d, false))];

  it('uses the following date for sleep, mood and energy, across a month end', () => {
    const next = (d: string) => addDaysIso(d, 1);
    const p = patterns({
      entries,
      sleep: [...drinkDays.map((d) => sleep(next(d), 6)), ...dryDays.map((d) => sleep(next(d), 8))],
      checkins: [
        ...drinkDays.map((d) => checkin(next(d), { mood: 2, energy: 1 })),
        ...dryDays.flatMap((d) => [checkin(next(d), { mood: 3, energy: 4 }), checkin(next(d), { mood: 5, energy: 4 })]),
      ],
    });
    expect(p.comparisons).toEqual([
      { key: 'sleep', drinking: { avg: 6, days: 5 }, dry: { avg: 8, days: 5 }, ready: true },
      { key: 'mood', drinking: { avg: 2, days: 5 }, dry: { avg: 4, days: 5 }, ready: true },
      { key: 'energy', drinking: { avg: 1, days: 5 }, dry: { avg: 4, days: 5 }, ready: true },
    ]);
    expect(p).toMatchObject({ drinkingDays: 5, dryDays: 5, unknownDays: 20 });
  });

  it('is not ready with 4 days on a side, counting only days that have a value', () => {
    const p = patterns({ entries, sleep: [...drinkDays, ...dryDays].slice(1).map((d) => sleep(addDaysIso(d, 1), 7)) });
    expect(p.comparisons[0]).toMatchObject({ drinking: { days: 4 }, dry: { days: 5 }, ready: false });
    expect(p.comparisons[1]).toMatchObject({ drinking: { avg: null, days: 0 }, ready: false });
  });

  it('falls back to sleep on a check-in when there is no sleep log', () => {
    const day = '2026-12-02';
    const checkins = [checkin('2026-12-03', { sleepHours: 5 })];
    expect(patterns({ entries: [entry(day, false)], checkins }).comparisons[0].dry).toEqual({ avg: 5, days: 1 });
    expect(patterns({ entries: [entry(day, false)], checkins, sleep: [sleep('2026-12-03', 8)] }).comparisons[0].dry.avg).toBe(8);
  });

  it('ignores entries older than 30 days', () => {
    expect(patterns({ entries: [entry('2026-11-20', true), entry('2026-11-21', true)] }).drinkingDays).toBe(1);
  });
});

describe('buildBonkPatterns desire', () => {
  it('groups by time of day, leaving out entries logged the next morning', () => {
    const p = patterns({
      entries: [
        ...days('2026-12-01', 5).map((d) => entry(d, false, '21:00', { desire: 4 })),
        ...days('2026-12-01', 4).map((d) => entry(d, false, '13:00', { desire: 1 })),
        entry('2026-12-10', false, '21:00', { desire: 1, loggedAt: local('2026-12-11', '08:00') }),
      ],
    });
    // Afternoon has 4 entries, morning none: too few to show.
    expect(p.desire.timeOfDay).toEqual([{ label: 'evening', avg: 4, entries: 5 }]);
  });

  it('groups by what was going on, highest first', () => {
    const ds = days('2026-12-01', 5);
    const p = patterns({
      entries: [
        ...ds.map((d) => entry(d, false, '21:00', { desire: 2, context: ['social'] })),
        ...ds.map((d) => entry(d, false, '20:00', { desire: 5, context: ['stress', 'tired'] })),
      ],
    });
    expect(p.desire.context.map((g) => [g.label, g.avg])).toEqual([['stress', 5], ['tired', 5], ['social', 2]]);
  });

  it('compares work days and workout days with other days, only when both have enough', () => {
    const on = days('2026-12-01', 5);
    const off = days('2026-12-02', 5);
    const entries = [...on.map((d) => entry(d, false, '21:00', { desire: 2 })), ...off.map((d) => entry(d, false, '21:00', { desire: 4 }))];
    const session = (date: string, extra: Partial<SessionLog> = {}) =>
      ({ id: date, date, mode: 'standard', completedAt: local(date, '12:00'), ...extra }) as SessionLog;
    const p = patterns({
      entries,
      workDates: on.slice(1),
      checkins: [checkin(on[0], { workDay: true })],
      sessions: [...on.map((d) => session(d)), session(off[0], { mode: 'skip' }), session(off[1], { completedAt: undefined })],
    });
    const expected = { on: { avg: 2, entries: 5 }, off: { avg: 4, entries: 5 } };
    expect(p.desire.workday).toEqual(expected);
    expect(p.desire.workout).toEqual(expected);
    expect(patterns({ entries }).desire.workout).toBeNull();
  });
});

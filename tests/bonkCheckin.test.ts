import { describe, expect, it } from 'vitest';
import {
  bonkDayOptions,
  bonkPushPayload,
  buildBonkRow,
  defaultBonkDate,
  drinksSinceLastCheckin,
  eveningTimeToIso,
  timeInputValue,
} from '@/lib/bonkCheckin';
import { fromRemote } from '@/lib/syncCodec';
import type { BonkCheckin, BonkDrink } from '@/lib/types';

const at = (iso: string) => new Date(iso); // no zone suffix = local time

describe('defaultBonkDate', () => {
  it('is yesterday before 5am and today from 5am', () => {
    expect(defaultBonkDate(at('2026-12-01T04:59:00'))).toBe('2026-11-30');
    expect(defaultBonkDate(at('2026-12-01T05:00:00'))).toBe('2026-12-01');
  });

  it('offers the logged day and the day before', () => {
    expect(bonkDayOptions(at('2026-12-01T09:00:00'))).toEqual({ today: '2026-12-01', lastNight: '2026-11-30' });
  });
});

describe('buildBonkRow', () => {
  const base = { id: 'b1', loggedAt: at('2026-12-01T21:00:00').toISOString(), date: '2026-12-01', desire: 4 as const };

  it('saves a No with just two answers', () => {
    expect(buildBonkRow({ ...base, drank: false })).toEqual({ ...base, drank: false });
  });

  it('keeps drinks and last drink on a Yes, and drops what helped', () => {
    const row = buildBonkRow({ ...base, drank: true, drinks: 2, lastDrinkTime: '20:30', helped: ['food'], context: ['social'], note: ' party ' });
    expect(row).toEqual({
      ...base,
      drank: true,
      drinks: 2,
      lastDrinkAt: at('2026-12-01T20:30:00').toISOString(),
      context: ['social'],
      note: 'party',
    });
  });

  it('puts a last drink after midnight on the next calendar day', () => {
    const row = buildBonkRow({ ...base, date: '2026-11-30', drank: true, drinks: 1, lastDrinkTime: '00:30' });
    expect(row.lastDrinkAt).toBe(at('2026-12-01T00:30:00').toISOString());
    expect(timeInputValue(row.lastDrinkAt)).toBe('00:30');
  });

  it('drops drinks on a No, and what helped when desire is under 3', () => {
    const no = buildBonkRow({ ...base, drank: false, drinks: 3, lastDrinkTime: '20:30', helped: ['food'] });
    expect(no).toEqual({ ...base, drank: false, helped: ['food'] });
    expect(buildBonkRow({ ...base, desire: 2, drank: false, helped: ['food'] })).not.toHaveProperty('helped');
  });
});

describe('drinksSinceLastCheckin', () => {
  const drink = (date: string, time: string): BonkDrink => ({ id: `${date}-${time}`, date, loggedAt: eveningTimeToIso(date, time) });
  const checkin = (iso: string) => ({ loggedAt: at(iso).toISOString() });
  const tonight = [drink('2026-12-01', '00:30'), drink('2026-12-01', '20:00'), drink('2026-12-01', '21:30')];

  it('returns that day in time order, with after-midnight drinks last', () => {
    const found = drinksSinceLastCheckin([...tonight, drink('2026-11-30', '21:00')], [], '2026-12-01');
    expect(found.map((d) => d.id)).toEqual(['2026-12-01-20:00', '2026-12-01-21:30', '2026-12-01-00:30']);
  });

  it('leaves out drinks already covered by a check-in', () => {
    const found = drinksSinceLastCheckin(tonight, [checkin('2026-12-01T12:00:00'), checkin('2026-12-01T21:00:00')], '2026-12-01');
    expect(found.map((d) => d.id)).toEqual(['2026-12-01-21:30', '2026-12-01-00:30']);
  });
});

describe('bonkPushPayload', () => {
  it('sends null for cleared fields, so an edit from Yes to No clears them on the server', () => {
    const local: BonkCheckin = { id: 'b1', date: '2026-12-01', loggedAt: '2026-12-02T03:00:00.000Z', desire: 2, drank: false };
    const remote = bonkPushPayload(local);
    expect(remote).toEqual({
      id: 'b1',
      date: '2026-12-01',
      logged_at: '2026-12-02T03:00:00.000Z',
      desire: 2,
      drank: false,
      drinks: null,
      last_drink_at: null,
      helped: null,
      context: null,
      note: null,
    });
    expect(fromRemote<BonkCheckin>(remote)).toEqual(local);
  });

  it('round-trips a full row', () => {
    const local: BonkCheckin = {
      id: 'b2', date: '2026-12-01', loggedAt: '2026-12-02T03:00:00.000Z', desire: 5, drank: true,
      drinks: 3, lastDrinkAt: '2026-12-02T02:30:00.000Z', context: ['stress'], note: 'x',
    };
    expect(fromRemote<BonkCheckin>(bonkPushPayload(local))).toEqual(local);
  });
});

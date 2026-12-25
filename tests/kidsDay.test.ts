import { describe, expect, it } from 'vitest';
import { buildKidsDayLogsExport, KIDS_DAY_SETTING_PREFIX, resolveKidsDay } from '@/lib/kidsDay';

const row = (kidsDay: boolean | undefined, date = '2026-12-25', loggedAt = `${date}T15:00:00.000Z`) => ({ date, loggedAt, kidsDay });
const answer = (kidsDay: boolean | null) => ({ kidsDay, updatedAt: '2026-12-25T18:00:00.000Z' });
const setting = (date: string, kidsDay: boolean | null) => ({
  id: `${KIDS_DAY_SETTING_PREFIX}${date}`,
  value: answer(kidsDay),
  editedAt: '2026-12-25T18:00:00.000Z',
});

describe('resolveKidsDay', () => {
  it('is not set without an answer', () => {
    expect(resolveKidsDay(undefined, []).kidsDay).toBeNull();
    expect(resolveKidsDay(undefined, [row(undefined)]).kidsDay).toBeNull();
  });

  it('uses answers logged on check-ins before the card; any Yes wins', () => {
    expect(resolveKidsDay(undefined, [row(false)]).kidsDay).toBe(false);
    expect(resolveKidsDay(undefined, [row(false), row(true), row(undefined)]).kidsDay).toBe(true);
  });

  it('lets the card overrule a check-in, including when cleared', () => {
    expect(resolveKidsDay(answer(false), [row(true)]).kidsDay).toBe(false);
    expect(resolveKidsDay(answer(null), [row(true)]).kidsDay).toBeNull();
  });
});

describe('buildKidsDayLogsExport', () => {
  it('gives one row per answered day from both sources, oldest first', () => {
    const settings = [
      setting('2026-12-26', true),
      setting('2026-12-25', false),
      setting('2026-12-24', null),
      { id: 'workout:workday:v1:2026-12-23', value: { shift: 'am' }, editedAt: '' },
    ];
    const rows = [row(true, '2026-12-25'), row(true, '2026-12-24'), row(true, '2026-12-20'), row(undefined, '2026-12-19')];
    expect(buildKidsDayLogsExport(settings, rows).map(({ date, kidsDay }) => [date, kidsDay])).toEqual([
      ['2026-12-20', true],
      ['2026-12-25', false],
      ['2026-12-26', true],
    ]);
  });
});

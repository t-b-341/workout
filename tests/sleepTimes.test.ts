import { describe, expect, it } from 'vitest';
import {
  buildSleepTimeLogsExport,
  parseSleepTimesForm,
  resolveSleepTimes,
  SLEEP_TIMES_SETTING_PREFIX,
  sleepDurationMin,
  sleepHoursFromTimes,
  sleepTimesSummary,
  sleepTimesToForm,
  type SleepDay,
} from '@/lib/sleepTimes';

const DATE = '2026-11-09';
/** "10:30" → form fields; '' leaves the time blank. */
const form = (sleep: string, sleepDay: SleepDay | null, wake: string) => {
  const [sleepHour = '', sleepMinute = ''] = sleep.split(':');
  const [wakeHour = '', wakeMinute = ''] = wake.split(':');
  return { sleepHour, sleepMinute, sleepDay, wakeHour, wakeMinute };
};
const error = (...args: Parameters<typeof form>) => {
  const parsed = parseSleepTimesForm(form(...args));
  return 'error' in parsed ? parsed.error : null;
};

describe('parseSleepTimesForm', () => {
  it('reads Previous day as PM and Same day as AM', () => {
    expect(parseSleepTimesForm(form('10:30', 'previous', '6:45'))).toEqual({ sleepMin: -90, wakeMin: 405 });
    expect(parseSleepTimesForm(form('1:00', 'same', '8:00'))).toEqual({ sleepMin: 60, wakeMin: 480 });
  });

  it('treats 12 as the start of the half day, and blank minutes as :00', () => {
    expect(parseSleepTimesForm(form('12:15', 'same', '11:59'))).toEqual({ sleepMin: 15, wakeMin: 719 });
    expect(parseSleepTimesForm(form('11', 'previous', '7'))).toEqual({ sleepMin: -60, wakeMin: 420 });
  });

  it('allows one time without the other', () => {
    expect(parseSleepTimesForm(form('', null, '6:45'))).toEqual({ sleepMin: null, wakeMin: 405 });
    expect(parseSleepTimesForm(form('11:00', 'previous', ''))).toEqual({ sleepMin: -60, wakeMin: null });
  });

  it('says what to fix', () => {
    expect(error('13:00', 'same', '')).toContain('Sleep time must be between');
    expect(error('', null, '0:30')).toContain('Wake time must be between');
    expect(error('', null, '6:60')).toContain('Wake time must be between');
    expect(error('', null, ':30')).toContain('Wake time must be between');
    expect(error('10:30', null, '6:45')).toContain('Choose Previous day or Same day');
    expect(error('7:00', 'same', '6:45')).toContain('earlier than wake time');
    expect(error('6:45', 'same', '6:45')).toContain('earlier than wake time');
  });

  it('round-trips through the form', () => {
    for (const times of [
      { sleepMin: -90, wakeMin: 405 },
      { sleepMin: 0, wakeMin: 719 },
      { sleepMin: -720, wakeMin: 5 },
      { sleepMin: null, wakeMin: null },
    ]) {
      expect(parseSleepTimesForm(sleepTimesToForm(times))).toEqual(times);
    }
  });
});

describe('totals', () => {
  it('counts across midnight', () => {
    expect(sleepDurationMin(DATE, { sleepMin: -90, wakeMin: 405 })).toBe(495);
    expect(sleepHoursFromTimes(DATE, { sleepMin: -90, wakeMin: 405 })).toBe(8.25);
    expect(sleepHoursFromTimes(DATE, { sleepMin: 60, wakeMin: 480 })).toBe(7);
  });

  it('has no total until both times are in', () => {
    expect(sleepHoursFromTimes(DATE, { sleepMin: -90, wakeMin: null })).toBeUndefined();
    expect(sleepHoursFromTimes(DATE, { sleepMin: null, wakeMin: 405 })).toBeUndefined();
  });

  it('describes the night', () => {
    expect(sleepTimesSummary(DATE, { sleepMin: -90, wakeMin: 405 })).toBe('10:30 PM → 6:45 AM · 8h 15m');
    expect(sleepTimesSummary(DATE, { sleepMin: 0, wakeMin: null })).toBe('Asleep 12:00 AM');
    expect(sleepTimesSummary(DATE, { sleepMin: null, wakeMin: 405 })).toBe('Woke 6:45 AM');
    expect(sleepTimesSummary(DATE, { sleepMin: null, wakeMin: null })).toBe('Not logged');
  });
});

describe('resolveSleepTimes', () => {
  it('drops values that are not times', () => {
    expect(resolveSleepTimes(undefined)).toEqual({ sleepMin: null, wakeMin: null, updatedAt: '' });
    expect(resolveSleepTimes({ sleepMin: 'x', wakeMin: 720, updatedAt: 'u' })).toEqual({ sleepMin: null, wakeMin: null, updatedAt: 'u' });
  });
});

describe('buildSleepTimeLogsExport', () => {
  it('gives one row per day with a time, oldest first, and skips cleared days', () => {
    const setting = (date: string, sleepMin: number | null, wakeMin: number | null) => ({
      id: `${SLEEP_TIMES_SETTING_PREFIX}${date}`,
      value: { sleepMin, wakeMin, updatedAt: 'u' },
      editedAt: 'e',
    });
    expect(
      buildSleepTimeLogsExport([
        setting('2026-11-10', null, 420),
        setting('2026-11-09', -90, 405),
        setting('2026-11-08', null, null),
        { id: 'workout:kidsday:v1:2026-11-07', value: { kidsDay: true }, editedAt: 'e' },
      ]),
    ).toEqual([
      { date: '2026-11-09', sleepAt: '2026-11-08T22:30', wakeAt: '2026-11-09T06:45', sleepHours: 8.25, updatedAt: 'u' },
      { date: '2026-11-10', sleepAt: null, wakeAt: '2026-11-10T07:00', sleepHours: null, updatedAt: 'u' },
    ]);
  });
});

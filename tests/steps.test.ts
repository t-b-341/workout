import { describe, expect, it } from 'vitest';
import { buildStepsLogs, parseSteps, STEPS_SETTING_PREFIX, stepsAverage7d } from '@/lib/steps';

const setting = (date: string, steps: unknown) => ({
  id: `${STEPS_SETTING_PREFIX}${date}`,
  value: { steps, updatedAt: 'u' },
  editedAt: 'e',
});

describe('parseSteps', () => {
  it('reads whole numbers, with or without commas', () => {
    expect(parseSteps('8432')).toBe(8432);
    expect(parseSteps(' 10,250 ')).toBe(10250);
    expect(parseSteps('0')).toBe(0);
  });

  it('rejects anything else', () => {
    for (const text of ['', '8.5', '-20', '9k', '200001']) expect(parseSteps(text)).toBeNull();
  });
});

describe('buildStepsLogs', () => {
  it('gives one row per logged day, oldest first, without cleared days', () => {
    const rows = buildStepsLogs([
      setting('2026-11-09', 9000),
      setting('2026-11-07', 0),
      setting('2026-11-08', null),
      { id: 'workout:kidsday:v1:2026-11-06', value: { kidsDay: true }, editedAt: 'e' },
    ]);
    expect(rows).toEqual([
      { date: '2026-11-07', steps: 0, updatedAt: 'u' },
      { date: '2026-11-09', steps: 9000, updatedAt: 'u' },
    ]);
  });
});

describe('stepsAverage7d', () => {
  it('averages the logged days among the last 7', () => {
    const logs = buildStepsLogs([
      setting('2026-11-02', 50000),
      setting('2026-11-03', 6000),
      setting('2026-11-09', 9001),
      setting('2026-11-10', 50000),
    ]);
    expect(stepsAverage7d(logs, '2026-11-09')).toEqual({ avg: 7501, count: 2 });
    expect(stepsAverage7d([], '2026-11-09')).toBeNull();
  });
});

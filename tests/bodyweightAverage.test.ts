import { describe, expect, it } from 'vitest';
import { bodyweightAverage7d, bodyweightSeries } from '@/lib/stats';
import type { BodyweightLog } from '@/lib/types';

const bw = (date: string, bodyweight: number): BodyweightLog => ({ id: `bw-${date}`, date, isoWeek: '2026-W01', bodyweight });

describe('bodyweightAverage7d', () => {
  it('averages the day and the 6 calendar days before it, not older or later ones', () => {
    const logs = [bw('2026-12-21', 300), bw('2026-12-22', 200), bw('2026-12-28', 204), bw('2026-12-29', 100)];
    expect(bodyweightAverage7d(logs, '2026-12-28')).toEqual({ avg: 202, count: 2 });
  });

  it('is null with no weigh-in in the window', () => {
    expect(bodyweightAverage7d([bw('2026-12-01', 200)], '2026-12-28')).toBeNull();
  });

  it('crosses month, year and daylight-saving boundaries', () => {
    expect(bodyweightAverage7d([bw('2025-12-28', 200), bw('2026-01-03', 202)], '2026-01-03')?.avg).toBe(201);
    expect(bodyweightAverage7d([bw('2026-10-27', 200), bw('2026-11-02', 202)], '2026-11-02')?.count).toBe(2);
  });
});

describe('bodyweightSeries', () => {
  it('sorts by date and gives weekly weigh-ins their own weight as the average', () => {
    const points = bodyweightSeries([bw('2026-12-08', 202), bw('2026-12-01', 200), bw('2026-12-10', 206)]);
    expect(points.map((p) => [p.date, p.avg7d])).toEqual([['2026-12-01', 200], ['2026-12-08', 202], ['2026-12-10', 204]]);
  });
});

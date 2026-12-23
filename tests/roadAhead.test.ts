import { describe, expect, it } from 'vitest';
import {
  buildRoadAhead,
  daysLine,
  goalTargetFor,
  goalWindowText,
  hasRoadAhead,
  roadAheadSummary,
  type RoadAhead,
} from '../src/lib/roadAhead';
import { LIFTS } from '../src/lib/seed';
import { addDaysIso } from '../src/lib/time';
import type { UserGoal } from '../src/lib/types';

const TODAY = '2026-11-09';
const at = (daysAgo: number, best1RM: number) => ({ date: addDaysIso(TODAY, -daysAgo), best1RM });
const RISING = [at(70, 375), at(56, 380), at(42, 385), at(28, 390), at(14, 395), at(0, 400)];
const without28 = RISING.filter((p) => p.best1RM !== 390);

function build(points: ReturnType<typeof at>[]): RoadAhead {
  const road = buildRoadAhead(points, TODAY);
  if (!road) throw new Error('expected a road');
  return road;
}

describe('buildRoadAhead', () => {
  it('carries a rising trend forward as a widening range', () => {
    const road = build(RISING);
    expect(road.status).toBe('rising');
    expect(road.level).toBeCloseTo(400, 5);
    expect(road.future).toHaveLength(27);
    expect(road.future[0]).toMatchObject({ date: TODAY, week: 0 });
    expect(road.future[12].date).toBe('2027-02-01');
    expect(road.future[12].low).toBeCloseTo(416.2, 1);
    expect(road.future[12].mid).toBeCloseTo(421.6, 1);
    expect(road.future[12].high).toBeCloseTo(427.1, 1);
    expect(roadAheadSummary(road, 'Deadlift', 12)).toBe('Could be around 415–425 by early February');
  });

  it('ignores an easy day beside a strong one', () => {
    const base = build(RISING);
    const road = build([...RISING, at(30, 300)]);
    expect(road.level).toBe(base.level);
    expect(road.future).toEqual(base.future);
    expect(road.dots.find((d) => d.e1rm === 300)?.strong).toBe(false);
    expect(road.dots.filter((d) => d.strong)).toHaveLength(6);
  });

  it('treats a lone easy day in a stretch as a gap', () => {
    const base = build(without28);
    const road = build([...without28, at(28, 300)]);
    expect(road.level).toBe(base.level);
    expect(road.future).toEqual(base.future);
    expect(road.dots.find((d) => d.e1rm === 300)?.strong).toBe(false);
  });

  it('treats an easy oldest stretch as a gap too', () => {
    const base = build(RISING.slice(1));
    const road = build([at(70, 300), ...RISING.slice(1)]);
    expect(road.dots[0].strong).toBe(false);
    expect(road.level).toBe(base.level);
    expect(road.future).toEqual(base.future);
    // A flat lifter must not look like a riser because the first day was easy.
    expect(build([at(42, 300), at(28, 400), at(14, 400), at(0, 400)]).status).toBe('steady');
  });

  it.each([
    ['in the middle', [400, 402, 460, 404, 406, 408]],
    ['at the start', [460, 402, 402, 404, 406, 408]],
  ])('is not taken over by one huge day %s', (_, maxes) => {
    const road = build(maxes.map((max, i) => at(70 - i * 14, max)));
    expect(road.dots.every((d) => d.strong)).toBe(true);
    expect(road.level).toBeGreaterThan(400);
    expect(road.level).toBeLessThan(415);
    expect(road.future[12].high).toBeLessThan(425);
  });

  it('does not drop for a two-week gap', () => {
    expect(build(without28).future[12].mid).toBeCloseTo(421.6, 1);
  });

  it('slows the climb over time', () => {
    const { future } = build(RISING);
    expect(future[26].mid - future[12].mid).toBeLessThan(future[12].mid - future[0].mid);
  });

  it('calls a falling trend steady', () => {
    const road = build([at(70, 420), at(56, 415), at(42, 410), at(28, 405), at(14, 400), at(0, 395)]);
    expect(road.status).toBe('steady');
    expect(roadAheadSummary(road, 'Deadlift', 12)).toBe('Holding steady around 410');
    expect(new Set(road.future.map((p) => p.mid)).size).toBe(1);
    expect(road.future[12].low).toBeCloseTo(407.5 * 0.975, 5);
    expect(road.future[12].high).toBeCloseTo(407.5 * 1.025, 5);
  });

  it('waits for three stretches of training', () => {
    const road = build([at(14, 395), at(0, 400)]);
    expect(road).toMatchObject({ status: 'learning', level: null, future: [] });
    expect(roadAheadSummary(road, 'Deadlift', 12)).toBe(
      'A few more weeks of Deadlift and the road ahead appears here',
    );
  });

  it('welcomes back after a long layoff', () => {
    const road = build([at(100, 400)]);
    expect(road).toMatchObject({ status: 'learning', dots: [], daysLast6Weeks: 0 });
    // A zero here would read as a telling-off.
    expect(daysLine(road, 'Deadlift')).toBeNull();
  });

  it('returns null when nothing usable is logged', () => {
    expect(buildRoadAhead([], TODAY)).toBeNull();
    expect(buildRoadAhead([at(-1, 400), at(3, 0)], TODAY)).toBeNull();
  });

  it('merges two workouts on one day', () => {
    const road = build([...RISING, at(0, 350)]);
    expect(road.dots).toHaveLength(6);
    expect(road.dots.at(-1)?.e1rm).toBe(400);
    expect(road.daysLast6Weeks).toBe(3);
    expect(daysLine(road, 'Deadlift')).toBe('3 Deadlift days in the last 6 weeks');
    expect(daysLine(build([at(0, 400)]), 'Deadlift')).toBe('1 Deadlift day in the last 6 weeks');
  });

  it('does not read a slope from strong days a day apart', () => {
    const road = build([at(28, 398), at(14, 398), at(13, 400)]);
    expect(road.status).toBe('rising');
    expect(road.future[12].mid - road.level!).toBeLessThan(5);
  });

  it('caps the climb', () => {
    const road = build([at(70, 300), at(56, 320), at(42, 340), at(28, 360), at(14, 380), at(0, 400)]);
    expect(road.future[12].high).toBeLessThanOrEqual(road.level! * 1.09);
  });
});

function goal(overrides: Partial<UserGoal>): UserGoal {
  return {
    id: 'g', userId: 'u', liftId: 'dl', label: '', metric: '1rm', targetValue: 410, targetReps: null,
    deadline: null, createdAt: '2026-01-01T00:00:00Z', achievedAt: null, baselineValue: 0, active: true,
    updatedAt: '2026-01-01T00:00:00Z', ...overrides,
  };
}

describe('goals', () => {
  it('gives a rough window', () => {
    const road = build(RISING);
    expect(goalWindowText(road, 410)).toBe('410 could land in December');
    expect(goalWindowText(road, 415)).toBe('415 could land between December and January');
    expect(goalWindowText(road, 435)).toMatch(/^435 could land as early as (February|March|April)$/);
    expect(goalWindowText(road, 400)).toBeNull();
    expect(goalWindowText(road, 600)).toBeNull();
  });

  it('uses the highest active max goal for the lift', () => {
    expect(goalTargetFor('dl', [goal({}), goal({ targetValue: 450 })])).toBe(450);
    expect(
      goalTargetFor('dl', [
        goal({ achievedAt: '2026-02-01T00:00:00Z' }),
        goal({ active: false }),
        goal({ metric: 'reps' }),
        goal({ metric: 'working_set' }),
        goal({ liftId: 'bp' }),
      ]),
    ).toBeNull();
    expect(goalTargetFor('p1_bw', [goal({ liftId: 'p1_bw' })])).toBeNull();
  });
});

describe('hasRoadAhead', () => {
  it('covers lifts with a meaningful max', () => {
    const has = (id: string) => hasRoadAhead(LIFTS.find((l) => l.id === id)!);
    expect(['dl', 'p1_bw'].map(has)).toEqual([true, true]);
    expect(['planks', 'ab_rollouts', 'liss'].map(has)).toEqual([false, false, false]);
  });
});

import { describe, expect, it } from 'vitest';
import { LIFTS } from '@/lib/seed';
import { OPENING_PR_SESSION_ID, bestFilterOptions, bestSets, parseBestFilter, rankableSets } from '@/lib/prBests';
import type { SessionLog, SetLog } from '@/lib/types';

const session = (id: string, date: string): SessionLog => ({
  id,
  date,
  templateId: 'L1',
  mode: 'standard',
  deload: false,
  watchFlags: [],
});

let n = 0;
const set = (sessionLogId: string, liftId: string, weight: number, reps: number, extra: Partial<SetLog> = {}): SetLog => ({
  id: `set-${++n}`,
  sessionLogId,
  liftId,
  prescriptionId: `L1-${liftId}`,
  setIndex: 0,
  weight,
  reps,
  status: 'completed',
  ...extra,
});

const ALL = { liftId: null, reps: null, period: null };
const sessions = [
  session('jul', '2026-07-06'),
  session('aug1', '2026-08-03'),
  session('aug2', '2026-08-17'),
  session('old', '2025-08-04'),
  session(OPENING_PR_SESSION_ID, '2026-08-10'),
];
const rows = (sets: SetLog[], filter: Partial<typeof ALL> | { liftId?: string; reps?: number; period?: string }) =>
  bestSets(rankableSets(sets, sessions, LIFTS), { ...ALL, ...filter }).flatMap((g) =>
    g.bests.map((b) => [g.liftId, b.reps, b.weight, b.date]),
  );

describe('bestSets', () => {
  const squat = [
    set('old', 'back_squat', 300, 3),
    set('jul', 'back_squat', 290, 3),
    set('aug1', 'back_squat', 275, 3),
    set('aug2', 'back_squat', 285, 3),
    set('aug2', 'back_squat', 295, 5),
    set('aug2', 'back_squat_paused', 400, 3),
  ];

  it("finds a month's best triple even when it was never a record", () => {
    expect(rows(squat, { liftId: 'back_squat', reps: 3, period: '2026-08' })).toEqual([
      ['back_squat', 3, 285, '2026-08-17'],
    ]);
  });

  it('filters by year, and shows every rep count of all time without filters', () => {
    expect(rows(squat, { liftId: 'back_squat', reps: 3, period: '2026' })).toEqual([['back_squat', 3, 290, '2026-07-06']]);
    expect(rows(squat, {})).toEqual([
      ['back_squat', 3, 300, '2025-08-04'],
      ['back_squat', 5, 295, '2026-08-17'],
      ['back_squat_paused', 3, 400, '2026-08-17'],
    ]);
  });

  it('skips warm-ups, unfinished sets, timed work and sets without a session', () => {
    const timed = LIFTS.find((l) => l.repUnit !== 'reps')!;
    const skipped = [
      set('jul', 'back_squat', 500, 3, { intent: 'warmup' }),
      set('jul', 'back_squat', 500, 3, { status: 'reduced' }),
      set('gone', 'back_squat', 500, 3),
      set('jul', 'back_squat', 0, 3),
      set('jul', timed.id, 500, 3),
    ];
    expect(rows(skipped, {})).toEqual([]);
  });

  it('keeps the first date on a tie, whatever order sets arrive in', () => {
    expect(rows([set('aug2', 'dl', 400, 1), set('jul', 'dl', 400, 1)], {})).toEqual([['dl', 1, 400, '2026-07-06']]);
  });

  it('ranks bodyweight pull-ups by most reps and assisted ones by least help', () => {
    const pulls = [
      set('jul', 'p1_bw', 0, 3),
      set('aug1', 'p1_bw', 0, 6),
      set('aug1', 'p1_bw', 10, 2),
      set('jul', 'p1_assisted', 50, 8),
      set('aug1', 'p1_assisted', 45, 8),
    ];
    expect(rows(pulls, { liftId: 'p1_bw' })).toEqual([
      ['p1_bw', 2, 10, '2026-08-03'],
      ['p1_bw', 6, 0, '2026-08-03'],
    ]);
    expect(rows(pulls, { liftId: 'p1_bw', reps: 3 })).toEqual([['p1_bw', 3, 0, '2026-07-06']]);
    expect(rows(pulls, { liftId: 'p1_assisted' })).toEqual([['p1_assisted', 8, 45, '2026-08-03']]);
  });

  it('counts opening PRs in all time only', () => {
    const sets = [set(OPENING_PR_SESSION_ID, 'back_squat', 335, 1), set('aug1', 'back_squat', 315, 1)];
    expect(rows(sets, {})).toEqual([['back_squat', 1, 335, '2026-08-10']]);
    expect(rows(sets, { period: '2026-08' })).toEqual([['back_squat', 1, 315, '2026-08-03']]);
  });
});

describe('best filters', () => {
  it('offers only what was logged, newest time first', () => {
    const sets = [set('old', 'dl', 400, 5), set('jul', 'dl', 400, 1), set('aug1', 'back_squat', 300, 3)];
    expect(bestFilterOptions(rankableSets(sets, sessions, LIFTS))).toEqual({
      lifts: [
        { id: 'back_squat', name: 'Back Squat' },
        { id: 'dl', name: LIFTS.find((l) => l.id === 'dl')!.name },
      ],
      reps: [1, 3, 5],
      years: ['2026', '2025'],
      months: ['2026-08', '2026-07', '2025-08'],
    });
  });

  it('reads the address and ignores nonsense', () => {
    const parse = (q: string) => parseBestFilter(new URLSearchParams(q));
    expect(parse('lift=dl&reps=3&when=2026-08')).toEqual({ liftId: 'dl', reps: 3, period: '2026-08' });
    expect(parse('when=2026')).toEqual({ ...ALL, period: '2026' });
    expect(parse('reps=-1&when=soon')).toEqual(ALL);
    expect(parse('')).toEqual(ALL);
  });
});

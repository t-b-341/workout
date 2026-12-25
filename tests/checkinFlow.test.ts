import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CHECKIN_FRESH_MS,
  CHECKIN_TAGS,
  applyPainCap,
  buildCheckinRow,
  buildTrainReadiness,
  checkinStatusLine,
  latestSchoolLoadToday,
  latestSleepToday,
  questionsNeeded,
  shouldOfferSupport,
  type CheckinLike,
} from '../src/lib/checkinFlow';
import { recommendMode } from '../src/lib/recommendMode';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const coreRow = (h: number, extra: Partial<CheckinLike> = {}): CheckinLike => ({
  loggedAt: hoursAgo(h),
  mood: 3,
  energy: 3,
  focus: 3,
  irritability: 3,
  ...extra,
});

describe('questionsNeeded', () => {
  it('asks everything relevant when there are no check-ins today', () => {
    expect(questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: [] })).toEqual({
      core: true,
      daily: true,
      sleep: true,
      schoolLoad: true,
      kidsDay: true,
      training: false,
    });
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: [] })).toEqual({
      core: true,
      daily: true,
      sleep: true,
      schoolLoad: true,
      kidsDay: true,
      training: true,
    });
  });

  it('skips Core on Train after a check-in 3 h ago', () => {
    const rows = [coreRow(3)];
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: rows }).core).toBe(false);
  });

  it('asks Core on Train after a check-in 5 h ago', () => {
    const rows = [coreRow(5)];
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: rows }).core).toBe(true);
  });

  it('treats exactly 4 h as stale', () => {
    expect(CHECKIN_FRESH_MS).toBe(4 * 3_600_000);
    const rows = [coreRow(4)];
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: rows }).core).toBe(true);
  });

  it('is a strict boundary: 1 ms inside 4 h is fresh, 1 ms outside is stale', () => {
    const at = (ms: number): CheckinLike[] => [
      { loggedAt: new Date(NOW.getTime() - ms).toISOString(), mood: 3, energy: 3, focus: 3, irritability: 3 },
    ];
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: at(CHECKIN_FRESH_MS - 1) }).core).toBe(false);
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: at(CHECKIN_FRESH_MS + 1) }).core).toBe(true);
  });

  it('always asks Core on Check in, even right after one', () => {
    const rows = [coreRow(0.1)];
    expect(questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: rows }).core).toBe(true);
  });

  it('does not count a stress-only (legacy) row as a fresh Core check-in', () => {
    const rows: CheckinLike[] = [{ loggedAt: hoursAgo(1) }];
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: rows }).core).toBe(true);
  });

  it('needs every Core answer: a row missing focus or irritability is not a fresh Core check-in', () => {
    const noFocus: CheckinLike[] = [{ loggedAt: hoursAgo(1), mood: 3, energy: 3, irritability: 2 }];
    const noIrritability: CheckinLike[] = [{ loggedAt: hoursAgo(1), mood: 3, energy: 3, focus: 4 }];
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: noFocus }).core).toBe(true);
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: noIrritability }).core).toBe(true);
  });

  it('skips Daily when sleep, school load and kids day are already logged today', () => {
    const rows = [coreRow(6, { sleepHours: 7, schoolLoad: 2, kidsDay: true })];
    expect(questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: rows }).daily).toBe(false);
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: rows }).daily).toBe(false);
  });

  it('tracks sleep and school load separately, once per day each', () => {
    const sleepOnly = questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: [coreRow(6, { sleepHours: 7 })] });
    expect(sleepOnly).toMatchObject({ daily: true, sleep: false, schoolLoad: true });
    const loadOnly = questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: [coreRow(6, { schoolLoad: 0 })] });
    expect(loadOnly).toMatchObject({ daily: true, sleep: true, schoolLoad: false });
  });

  it('asks kids day once per local day, and No counts as answered', () => {
    const ask = (rows: CheckinLike[]) => questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: rows }).kidsDay;
    expect(ask([coreRow(6)])).toBe(true);
    expect(ask([coreRow(6, { kidsDay: false }), coreRow(1)])).toBe(false);
    expect(ask([coreRow(6, { kidsDay: true })])).toBe(false);
    expect(ask([coreRow(48, { kidsDay: true })])).toBe(true);
  });

  it('does not ask kids day on Train when no check-in row will be saved', () => {
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: [coreRow(1)] }).kidsDay).toBe(false);
  });

  it('asks Daily when no check-in today has sleep yet', () => {
    const rows = [coreRow(1), coreRow(2)];
    expect(questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: rows }).daily).toBe(true);
  });

  it('asks Training only on Train', () => {
    const rows = [coreRow(1, { sleepHours: 7, schoolLoad: 1, kidsDay: false })];
    expect(questionsNeeded({ now: NOW, mode: 'train', todaysCheckins: rows })).toEqual({
      core: false,
      daily: false,
      sleep: false,
      schoolLoad: false,
      kidsDay: false,
      training: true,
    });
    expect(questionsNeeded({ now: NOW, mode: 'checkin', todaysCheckins: rows }).training).toBe(false);
  });
});

describe('latestSleepToday', () => {
  it('returns undefined when sleep is not yet logged', () => {
    expect(latestSleepToday([])).toBeUndefined();
    expect(latestSleepToday([coreRow(1)])).toBeUndefined();
  });

  it('returns the most recently logged sleep value, regardless of array order', () => {
    const rows = [coreRow(1, { sleepHours: 6.5 }), coreRow(5, { sleepHours: 8 }), coreRow(0.5)];
    expect(latestSleepToday(rows)).toBe(6.5);
    expect(latestSleepToday([...rows].reverse())).toBe(6.5);
  });

  it('keeps 0 h of sleep as a real value', () => {
    expect(latestSleepToday([coreRow(1, { sleepHours: 0 })])).toBe(0);
  });
});

describe('local calendar day for sleep (America/Chicago)', () => {
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/Chicago';
  });
  afterAll(() => {
    process.env.TZ = originalTz;
  });

  it('runs in Chicago time (guard)', () => {
    // 03:30 UTC on Dec 21 is 9:30 pm on Dec 20 in Chicago (CST, UTC-6).
    const d = new Date('2026-12-21T03:30:00.000Z');
    expect(d.getHours()).toBe(21);
    expect(d.getDate()).toBe(20);
  });

  it('9:30 pm local still counts this morning\'s sleep (UTC would call it tomorrow)', () => {
    const now = new Date('2026-12-21T03:30:00.000Z'); // Dec 20, 9:30 pm CST
    const rows: CheckinLike[] = [{ loggedAt: '2026-12-20T13:00:00.000Z', sleepHours: 7 }]; // Dec 20, 7:00 am CST
    expect(latestSleepToday(rows, now)).toBe(7);
    expect(questionsNeeded({ now, mode: 'checkin', todaysCheckins: rows }).sleep).toBe(false);
  });

  it('last night\'s 9:30 pm check-in does not count as today\'s sleep (UTC would say same day)', () => {
    const now = new Date('2026-12-20T13:00:00.000Z'); // Dec 20, 7:00 am CST
    const rows: CheckinLike[] = [{ loggedAt: '2026-12-20T03:30:00.000Z', sleepHours: 7 }]; // Dec 19, 9:30 pm CST
    expect(latestSleepToday(rows, now)).toBeUndefined();
    expect(questionsNeeded({ now, mode: 'checkin', todaysCheckins: rows }).sleep).toBe(true);
  });
});

describe('shouldOfferSupport', () => {
  it('offers support at mood 2 and below', () => {
    expect(shouldOfferSupport({ mood: 2, stress: 1 })).toBe(true);
    expect(shouldOfferSupport({ mood: 1, stress: 1 })).toBe(true);
  });

  it('offers support at stress 4 and above', () => {
    expect(shouldOfferSupport({ mood: 5, stress: 4 })).toBe(true);
    expect(shouldOfferSupport({ mood: 5, stress: 5 })).toBe(true);
  });

  it('does not offer support just inside the edges (mood 3, stress 3)', () => {
    expect(shouldOfferSupport({ mood: 3, stress: 3 })).toBe(false);
    expect(shouldOfferSupport({ mood: 3, stress: 1 })).toBe(false);
    expect(shouldOfferSupport({ mood: 5, stress: 3 })).toBe(false);
  });

  it('ignores missing answers', () => {
    expect(shouldOfferSupport({})).toBe(false);
    expect(shouldOfferSupport({ stress: 4 })).toBe(true);
    expect(shouldOfferSupport({ mood: 2 })).toBe(true);
  });
});

describe('applyPainCap', () => {
  it('caps standard to light and names the site', () => {
    const rec = applyPainCap(recommendMode(8, 2, 4), 'knee-L');
    expect(rec.mode).toBe('light');
    expect(rec.note).toMatch(/Knee/i);
  });

  it('leaves skip as skip', () => {
    const rec = applyPainCap(recommendMode(8, 2, 1), 'back-low');
    expect(rec.mode).toBe('skip');
    expect(rec.reason).toBe('Energy is in the floor — take the recovery day.');
  });

  it('keeps light as light and adds the note', () => {
    const rec = applyPainCap(recommendMode(4, 2, 2), 'neck');
    expect(rec.mode).toBe('light');
    expect(rec.note).toBeDefined();
  });

  it('appends to an existing note', () => {
    const base = recommendMode(8, 2, 4, { schoolLoad: 2 });
    const rec = applyPainCap(base, 'neck');
    expect(rec.note?.startsWith(base.note!)).toBe(true);
    expect(rec.note).toContain(' · ');
  });

  it('uses an unknown site string as-is', () => {
    expect(applyPainCap(recommendMode(8, 2, 4), 'left pinky').note).toContain('left pinky');
  });

  it('returns the input unchanged when pain is absent', () => {
    for (const base of [recommendMode(8, 2, 4), recommendMode(4, 2, 2), recommendMode(8, 2, 1)]) {
      expect(applyPainCap(base, undefined)).toEqual(base);
      expect(applyPainCap(base, '')).toEqual(base);
    }
  });

  it('does not mutate the input recommendation', () => {
    const base = recommendMode(8, 2, 4);
    const copy = { ...base };
    applyPainCap(base, 'knee-R');
    expect(base).toEqual(copy);
  });
});

describe('buildCheckinRow', () => {
  const core = { mood: 2, energy: 3, focus: 4, irritability: 5, stress: 4 } as const;
  const now = new Date('2026-12-20T14:10:00.000Z');

  it('saves all Core answers, with stress as rating', () => {
    const row = buildCheckinRow({ id: 'st-1', now, core });
    expect(row).toMatchObject({ id: 'st-1', loggedAt: now.toISOString(), rating: 4, mood: 2, energy: 3, focus: 4, irritability: 5 });
    expect(row.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('omits sleep, note and tags when not given, and trims the note', () => {
    const bare = buildCheckinRow({ id: 'a', now, core, note: '   ' });
    for (const k of ['sleepHours', 'comment', 'tags', 'kidsDay', 'workDay']) expect(k in bare).toBe(false);
    expect(buildCheckinRow({ id: 'b', now, core, note: ' long day ', sleepHours: 6 })).toMatchObject({ comment: 'long day', sleepHours: 6 });
  });

  it('saves school load, including 0 (none)', () => {
    expect(buildCheckinRow({ id: 's3', now, core, schoolLoad: 3 }).schoolLoad).toBe(3);
    expect(buildCheckinRow({ id: 's0', now, core, schoolLoad: 0 }).schoolLoad).toBe(0);
    expect('schoolLoad' in buildCheckinRow({ id: 'sx', now, core })).toBe(false);
  });

  it('sets workDay from the work tag', () => {
    const row = buildCheckinRow({ id: 'c', now, core, tags: ['work', 'Sarah', 'work'] });
    expect(row.tags).toEqual(['work', 'Sarah']);
    expect(row.workDay).toBe(true);
    expect('workDay' in buildCheckinRow({ id: 'd', now, core, tags: ['school'] })).toBe(false);
  });

  it('saves the kids day answer, including No, and omits it when not asked', () => {
    expect(buildCheckinRow({ id: 'k1', now, core, kidsDay: true }).kidsDay).toBe(true);
    expect(buildCheckinRow({ id: 'k0', now, core, kidsDay: false }).kidsDay).toBe(false);
    expect('kidsDay' in buildCheckinRow({ id: 'kx', now, core })).toBe(false);
  });

  it('no longer offers a kids tag', () => {
    expect(CHECKIN_TAGS).not.toContain('kids');
  });

  it('uses the local calendar day for date (America/Chicago, 9:30 pm)', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'America/Chicago';
    try {
      const row = buildCheckinRow({ id: 'e', now: new Date('2026-12-21T03:30:00.000Z'), core });
      expect(row.date).toBe('2026-12-20');
    } finally {
      process.env.TZ = tz;
    }
  });

  it('feeds questionsNeeded as a fresh Core check-in', () => {
    const row = buildCheckinRow({ id: 'f', now, core, sleepHours: 7, schoolLoad: 2, kidsDay: false });
    expect(questionsNeeded({ now: new Date(now.getTime() + 60_000), mode: 'train', todaysCheckins: [row] })).toEqual({
      core: false,
      daily: false,
      sleep: false,
      schoolLoad: false,
      kidsDay: false,
      training: true,
    });
  });
});

describe('buildTrainReadiness', () => {
  const session = { id: 'sess-1', date: '2026-12-20' };
  const now = new Date('2026-12-20T14:15:00.000Z');

  it('builds the readiness row and the plain recommendMode result without pain', () => {
    const { readiness, recommendation } = buildTrainReadiness({
      session,
      now,
      sleepHours: 8,
      training: { soreness: 2, motivation: 4 },
    });
    expect(readiness).toEqual({
      id: 'readiness-sess-1',
      sessionLogId: 'sess-1',
      date: '2026-12-20',
      sleepHours: 8,
      soreness: 2,
      motivation: 4,
      createdAt: now.toISOString(),
    });
    expect(recommendation).toEqual(recommendMode(8, 2, 4));
  });

  it('caps to light and stores painSite when pain is reported', () => {
    const { readiness, recommendation } = buildTrainReadiness({
      session,
      now,
      sleepHours: 8,
      training: { soreness: 2, motivation: 4, painSite: 'knee-L' },
    });
    expect(readiness.painSite).toBe('knee-L');
    expect(recommendation.mode).toBe('light');
  });

  it('keeps HRV from an existing readiness row and uses it in the recommendation', () => {
    const existing = {
      id: 'readiness-sess-1',
      sessionLogId: 'sess-1',
      date: '2026-12-20',
      sleepHours: 8,
      soreness: 2,
      motivation: 3,
      hrvRmssd: 28,
      hrvMeasuredMin: 5,
      hrvSkipped: false,
      napDurationMin: 20,
      napTiming: 'early' as const,
      createdAt: '2026-12-20T12:00:00.000Z',
    };
    const { readiness, recommendation } = buildTrainReadiness({
      session,
      now,
      sleepHours: 8,
      training: { soreness: 2, motivation: 4 },
      existing,
    });
    expect(readiness).toMatchObject({ hrvRmssd: 28, hrvMeasuredMin: 5, napDurationMin: 20, soreness: 2, motivation: 4 });
    expect(recommendation).toEqual(recommendMode(8, 2, 4, { hrvRmssd: 28, hrvSkipped: false }));
    expect(recommendation.mode).toBe('light');
  });

  it('clears an old painSite when pain is now no, and clears nap when 0 is entered', () => {
    const existing = {
      id: 'readiness-sess-1',
      sessionLogId: 'sess-1',
      date: '2026-12-20',
      sleepHours: 8,
      soreness: 2,
      motivation: 3,
      painSite: 'neck',
      napDurationMin: 30,
      napTiming: 'late' as const,
      createdAt: '2026-12-20T12:00:00.000Z',
    };
    const { readiness } = buildTrainReadiness({ session, now, sleepHours: 8, napDurationMin: 0, training: { soreness: 2, motivation: 4 }, existing });
    expect('painSite' in readiness || 'napDurationMin' in readiness || 'napTiming' in readiness).toBe(false);
  });

  it('uses school load from the check-in for the recommendation note and the readiness row', () => {
    const heavy = buildTrainReadiness({ session, now, sleepHours: 8, schoolLoad: 3, training: { soreness: 2, motivation: 4 } });
    expect(heavy.recommendation).toEqual(recommendMode(8, 2, 4, { schoolLoad: 3 }));
    expect(heavy.recommendation.note).toMatch(/school/i);
    expect(heavy.readiness.schoolLoad).toBe(3);
    const none = buildTrainReadiness({ session, now, sleepHours: 8, schoolLoad: 0, training: { soreness: 2, motivation: 4 } });
    expect('schoolLoad' in none.readiness).toBe(false);
    expect(none.recommendation.note).toBeUndefined();
  });

  it('keeps nap fields only when a nap was taken', () => {
    const none = buildTrainReadiness({ session, now, sleepHours: 7, napDurationMin: 0, napTiming: 'late', training: { soreness: 2, motivation: 3 } });
    expect('napDurationMin' in none.readiness || 'napTiming' in none.readiness).toBe(false);
    const nap = buildTrainReadiness({ session, now, sleepHours: 7, sleepInterruptions: 2, napDurationMin: 30, training: { soreness: 2, motivation: 3 } });
    expect(nap.readiness).toMatchObject({ napDurationMin: 30, napTiming: 'early', sleepInterruptions: 2 });
  });
});

describe('latestSchoolLoadToday', () => {
  it('returns the most recent school load today, ignoring rows without it', () => {
    const rows: CheckinLike[] = [
      { loggedAt: hoursAgo(5), schoolLoad: 1 },
      { loggedAt: hoursAgo(2), schoolLoad: 3 },
      { loggedAt: hoursAgo(1) },
    ];
    expect(latestSchoolLoadToday(rows, NOW)).toBe(3);
    expect(latestSchoolLoadToday([], NOW)).toBeUndefined();
  });

  it('keeps 0 (none) as a real value', () => {
    expect(latestSchoolLoadToday([{ loggedAt: hoursAgo(1), schoolLoad: 0 }], NOW)).toBe(0);
  });
});

describe('checkinStatusLine (America/Chicago)', () => {
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/Chicago';
  });
  afterAll(() => {
    process.env.TZ = originalTz;
  });
  const now = new Date('2026-12-20T20:00:00.000Z'); // 2:00 pm CST

  it('shows the latest check-in with mood and energy, plus template and mode', () => {
    const rows: CheckinLike[] = [
      { loggedAt: '2026-12-20T14:10:00.000Z', mood: 3, energy: 2 }, // 8:10 am
      { loggedAt: '2026-12-20T13:00:00.000Z', mood: 5, energy: 5 },
      { loggedAt: '2026-12-20T19:00:00.000Z' }, // stress-only row, ignored
    ];
    expect(checkinStatusLine({ todaysCheckins: rows, now, templateLabel: 'L1', mode: 'standard' })).toBe(
      'Last check-in 8:10am · mood 3 · energy 2 · L1 standard',
    );
  });

  it('says when there is no check-in yet today', () => {
    const yesterday: CheckinLike[] = [{ loggedAt: '2026-12-20T03:00:00.000Z', mood: 4, energy: 4 }]; // Dec 19, 9 pm CST
    expect(checkinStatusLine({ todaysCheckins: yesterday, now, templateLabel: 'U1', mode: 'light' })).toBe(
      'No check-in yet today · U1 light',
    );
  });
});

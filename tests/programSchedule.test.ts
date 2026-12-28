import { describe, expect, it } from 'vitest';
import { DEFAULT_PROGRAM_FORMAT, type FormatChange, type ProgramFormat } from '@/lib/programFormat';
import { buildSchedule, type ScheduleRow } from '@/lib/programSchedule';
import { TEMPLATES } from '@/lib/seed';
import type { CardioLog, SessionLog, SetLog } from '@/lib/types';

const WED = '2026-11-11';
const from = (date: string, format: ProgramFormat['format']): FormatChange => ({
  from: date,
  value: { ...DEFAULT_PROGRAM_FORMAT, format },
});

const finishedU1: SessionLog = {
  id: '2026-11-09-U1',
  date: '2026-11-09',
  templateId: 'U1',
  mode: 'standard',
  deload: false,
  watchFlags: [],
  completedAt: '2026-11-09T17:00:00.000Z',
};
const cardioLog = (type: CardioLog['type']): CardioLog => ({ id: type, date: WED, type, durationMin: 30 });

function rows(input: {
  changes?: FormatChange[];
  sessions?: SessionLog[];
  sets?: SetLog[];
  cardio?: CardioLog[];
  hidden?: string[];
  week?: number;
}): string[] {
  const weeks = buildSchedule({
    templates: TEMPLATES,
    sessions: input.sessions ?? [],
    sets: input.sets ?? [],
    cardio: input.cardio ?? [],
    changes: input.changes ?? [],
    hidden: input.hidden ?? [],
    today: WED,
    weeks: 2,
    meso: undefined,
  });
  expect(weeks.map((w) => [w.weekStart, w.weekEnd])).toEqual([
    ['2026-11-09', '2026-11-15'],
    ['2026-11-16', '2026-11-22'],
  ]);
  const what = (r: ScheduleRow) => (r.kind === 'cardio' ? 'cardio' : r.template.id);
  return weeks[input.week ?? 0].rows.map((r) => `${r.date.slice(8)} ${what(r)} ${r.status}`);
}

describe('buildSchedule', () => {
  it('standard: every workout on its weekday, Sunday last, hidden ones included', () => {
    expect(rows({ sessions: [finishedU1], hidden: ['L2'] })).toEqual([
      '09 U1 completed',
      '10 L1 missed',
      '11 U2 today',
      '12 L2 upcoming',
      '13 U3 upcoming',
      '14 L3 upcoming',
      '15 S1 upcoming',
    ]);
  });

  it('keeps partial and skipped days', () => {
    const l1 = { ...finishedU1, id: '2026-11-10-L1', date: '2026-11-10', templateId: 'L1' as const, completedAt: undefined };
    const set = { id: 's', sessionLogId: l1.id, liftId: 'dl' } as SetLog;
    expect(rows({ sessions: [l1], sets: [set] })[1]).toBe('10 L1 partial');
    expect(rows({ sessions: [{ ...l1, sessionStatus: 'skipped' }], sets: [set] })[1]).toBe('10 L1 skipped');
  });

  it('cardio week: cardio rows, and nothing on rest days', () => {
    expect(rows({ changes: [from('2026-11-02', 'cardioWeek')], hidden: ['L2'], week: 1 })).toEqual([
      '16 U1 upcoming',
      '17 L1 upcoming',
      '18 cardio upcoming',
      '19 U2 upcoming',
      '21 cardio upcoming',
    ]);
  });

  it('a cardio day is done after LISS or intervals, not after a work shift', () => {
    const changes = [from('2026-11-02', 'cardioWeek')];
    expect(rows({ changes, cardio: [cardioLog('occupational')] })).toContain('11 cardio today');
    expect(rows({ changes, cardio: [cardioLog('liss')] })).toContain('11 cardio completed');
    expect(rows({ changes, cardio: [cardioLog('intervals')] })).toContain('11 cardio completed');
  });

  it('a workout done instead of cardio counts for its planned day, and nothing is missed', () => {
    const changes = [from('2026-11-02', 'cardioWeek')];
    const u2 = { ...finishedU1, id: '2026-11-11-U2', date: WED, templateId: 'U2' as const };
    expect(rows({ changes, sessions: [finishedU1, u2] })).toEqual([
      '09 U1 completed',
      '10 L1 missed',
      '11 U2 completed',
      '13 L2 upcoming',
      '14 cardio upcoming',
    ]);
    expect(rows({ changes, sessions: [u2], cardio: [cardioLog('liss')] }).slice(2, 4)).toEqual([
      '11 cardio completed',
      '11 U2 completed',
    ]);
  });

  it('cardio week: shows finished workouts that were not planned, or were hidden later', () => {
    const changes = [from('2026-11-02', 'cardioWeek')];
    const u3 = { ...finishedU1, id: '2026-11-10-U3', date: '2026-11-10', templateId: 'U3' as const };
    expect(rows({ changes, sessions: [finishedU1, u3], hidden: ['U1'] }).slice(0, 3)).toEqual([
      '09 U1 completed',
      '10 L1 missed',
      '10 U3 completed',
    ]);
  });

  it('switching midweek keeps the earlier days as they were planned', () => {
    expect(rows({ changes: [from(WED, 'cardioWeek')], sessions: [finishedU1] }).slice(0, 3)).toEqual([
      '09 U1 completed',
      '10 L1 missed',
      '11 cardio today',
    ]);
  });

  it('rotation days show only what was finished, never missed', () => {
    const sinceLastWeek = [from('2026-11-02', 'rotation')];
    expect(rows({ changes: sinceLastWeek })).toEqual([]);
    expect(rows({ changes: sinceLastWeek, sessions: [finishedU1] })).toEqual(['09 U1 completed']);
    expect(rows({ changes: [from(WED, 'rotation')], sessions: [finishedU1] })).toEqual([
      '09 U1 completed',
      '10 L1 missed',
    ]);
  });
});

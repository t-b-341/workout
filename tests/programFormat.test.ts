import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROGRAM_FORMAT,
  effectiveHidden,
  formatOn,
  parseProgramFormat,
  rotationLetter,
  rotationState,
  selectableTemplates,
  slotOn,
  suggestForDate,
  visibleRotation,
  workoutName,
  type DaySlot,
  type ProgramFormat,
  type WorkoutId,
} from '@/lib/programFormat';
import { TEMPLATES, defaultTemplateForLocalDate } from '@/lib/seed';
import type { SessionLog, TemplateId } from '@/lib/types';

const MON = '2026-11-09';
const TUE = '2026-11-10';
const WED = '2026-11-11';
const SUN = '2026-11-15';

const loop: WorkoutId[] = ['U1', 'L1', 'U2'];
const rotation: ProgramFormat = { ...DEFAULT_PROGRAM_FORMAT, format: 'rotation', rotation: loop };
const cardioWeek: ProgramFormat = { ...DEFAULT_PROGRAM_FORMAT, format: 'cardioWeek' };

function session(templateId: TemplateId, date: string, extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id: `${date}-${templateId}`,
    date,
    templateId,
    mode: 'standard',
    deload: false,
    watchFlags: [],
    startedAt: `${date}T16:00:00.000Z`,
    completedAt: `${date}T17:00:00.000Z`,
    ...extra,
  };
}
const started = { completedAt: undefined };

const suggest = (format: ProgramFormat, date: string, sessions: SessionLog[] = [], hidden: string[] = []) =>
  suggestForDate({ format, templates: TEMPLATES, hidden, sessions, date });

describe('rotationState', () => {
  it('starts at the first workout', () => {
    expect(rotationState(loop, [])).toEqual({ next: 'U1', last: null });
  });

  it('moves to the workout after the last finished one', () => {
    expect(rotationState(loop, [session('U1', MON)])).toEqual({ next: 'L1', last: { templateId: 'U1', date: MON } });
  });

  it('wraps at the end of the loop', () => {
    expect(rotationState(loop, [session('U1', MON), session('U2', WED)]).next).toBe('U1');
  });

  it('ignores workouts outside the loop, quick sessions, unfinished and skipped ones', () => {
    const sessions = [
      session('U1', MON),
      session('QUICK', TUE),
      session('S1', TUE),
      session('L1', TUE, started),
      session('L1', WED, { sessionStatus: 'skipped' }),
    ];
    expect(rotationState(loop, sessions).next).toBe('L1');
  });

  it('orders two workouts on one day by finish time', () => {
    const sessions = [
      session('L1', MON, { completedAt: `${MON}T20:00:00.000Z` }),
      session('U1', MON, { completedAt: `${MON}T17:00:00.000Z` }),
    ];
    expect(rotationState(loop, sessions).next).toBe('U2');
  });
});

describe('suggestForDate: rotation', () => {
  it('keeps the finished workout for the rest of that day, then moves on', () => {
    const sessions = [session('U1', MON)];
    expect(suggest(rotation, MON, sessions)).toEqual({ kind: 'workout', templateId: 'U1' });
    expect(suggest(rotation, TUE, sessions)).toEqual({ kind: 'workout', templateId: 'L1' });
  });

  it('days off change nothing', () => {
    expect(suggest(rotation, '2026-11-21', [session('U1', MON)])).toEqual({ kind: 'workout', templateId: 'L1' });
  });

  it('a quick session today does not replace the suggestion', () => {
    expect(suggest(rotation, MON, [session('QUICK', MON)])).toEqual({ kind: 'workout', templateId: 'U1' });
  });

  it('skips hidden workouts, and shows the whole loop when all are hidden', () => {
    const sessions = [session('U1', MON)];
    expect(suggest(rotation, TUE, sessions, ['L1'])).toEqual({ kind: 'workout', templateId: 'U2' });
    expect(visibleRotation(loop, loop)).toEqual(loop);
    expect(suggest(rotation, TUE, [], ['U1', 'L1', 'U2'])).toEqual({ kind: 'workout', templateId: 'U1' });
  });

  it('continues after a hidden workout that was the last one done', () => {
    expect(suggest(rotation, WED, [session('U1', MON), session('L1', TUE)], ['L1'])).toEqual({
      kind: 'workout',
      templateId: 'U2',
    });
  });
});

describe('suggestForDate: upper/lower + cardio, trained on an off day', () => {
  const NEXT_MON = '2026-11-16';

  it('the planned day becomes rest once its workout was done on the off day before it', () => {
    expect(suggest(cardioWeek, '2026-11-12', [session('U2', WED)])).toEqual({ kind: 'rest', nextWorkout: 'L2' });
    expect(suggest(cardioWeek, NEXT_MON, [session('U1', '2026-11-14')])).toEqual({ kind: 'rest', nextWorkout: 'L1' });
  });

  it('nothing moves for an unfinished workout, another workout, or one done before the last planned day', () => {
    const planned = { kind: 'workout', templateId: 'U2' };
    expect(suggest(cardioWeek, '2026-11-12', [session('U2', WED, started)])).toEqual(planned);
    expect(suggest(cardioWeek, '2026-11-12', [session('L2', WED)])).toEqual(planned);
    expect(suggest(cardioWeek, '2026-11-12', [session('U2', MON)])).toEqual(planned);
  });
});

describe('suggestForDate: upper/lower + cardio', () => {
  it('follows the week, and names the next workout on cardio and rest days', () => {
    expect(suggest(cardioWeek, MON)).toEqual({ kind: 'workout', templateId: 'U1' });
    expect(suggest(cardioWeek, WED)).toEqual({ kind: 'cardio', nextWorkout: 'U2' });
    expect(suggest(cardioWeek, SUN)).toEqual({ kind: 'rest', nextWorkout: 'U1' });
  });

  it('a hidden workout becomes rest', () => {
    expect(slotOn(cardioWeek, MON, ['U1'])).toBe('rest');
    expect(suggest(cardioWeek, MON, [], ['U1'])).toEqual({ kind: 'rest', nextWorkout: 'L1' });
  });

  it('has no next workout when every day is rest', () => {
    const week = Array<DaySlot>(7).fill('rest');
    expect(suggest({ ...cardioWeek, week }, MON)).toEqual({ kind: 'rest', nextWorkout: null });
  });

  it('shows a workout started on a cardio day', () => {
    expect(suggest(cardioWeek, WED, [session('L1', WED, started)])).toEqual({ kind: 'workout', templateId: 'L1' });
  });
});

describe('suggestForDate: standard', () => {
  it('matches the weekday default all week, whatever was trained', () => {
    for (let day = 9; day <= 15; day++) {
      const date = `2026-11-${String(day).padStart(2, '0')}`;
      const expected = defaultTemplateForLocalDate(TEMPLATES, new Date(`${date}T12:00:00`)).id;
      expect(suggest(DEFAULT_PROGRAM_FORMAT, date, [session('L3', date)])).toEqual({
        kind: 'workout',
        templateId: expected,
      });
    }
  });
});

describe('stored values', () => {
  it('uses the format in force on each date', () => {
    const changes = [
      { from: '2026-11-04', value: rotation },
      { from: '2026-11-11', value: cardioWeek },
    ];
    expect(formatOn(changes, '2026-11-03')).toEqual(DEFAULT_PROGRAM_FORMAT);
    expect(formatOn(changes, '2026-11-10')).toEqual(rotation);
    expect(formatOn(changes, '2026-11-11')).toEqual(cardioWeek);
  });

  it('falls back field by field', () => {
    expect(parseProgramFormat(undefined)).toEqual(DEFAULT_PROGRAM_FORMAT);
    expect(parseProgramFormat('x')).toEqual(DEFAULT_PROGRAM_FORMAT);
    expect(parseProgramFormat({ format: 'rotation', rotation: ['U1', 'U1', 'ZZ', 'QUICK'], week: ['U1'] })).toEqual({
      format: 'rotation',
      rotation: ['U1'],
      week: DEFAULT_PROGRAM_FORMAT.week,
    });
    expect(parseProgramFormat({ rotation: [] }).rotation).toEqual(DEFAULT_PROGRAM_FORMAT.rotation);
    expect(parseProgramFormat(cardioWeek)).toEqual(cardioWeek);
  });

  it('treats hiding every workout as hiding none', () => {
    const all = TEMPLATES.map((t) => t.id);
    expect(effectiveHidden(TEMPLATES, all)).toEqual([]);
    expect(effectiveHidden(TEMPLATES, ['U1'])).toEqual(['U1']);
  });
});

describe('selectableTemplates', () => {
  const ids = (hidden: string[], suggested: WorkoutId) =>
    selectableTemplates(TEMPLATES, hidden, suggested).map((t) => t.id);

  it('leaves out hidden workouts and quick sessions', () => {
    expect(ids(['L1', 'S1'], 'U1').sort()).toEqual(['L2', 'L3', 'U1', 'U2', 'U3']);
  });

  it('keeps a hidden workout that is suggested, e.g. already trained today', () => {
    expect(ids(['L1', 'S1'], 'L1')).toContain('L1');
  });

  it('shows every workout when all are hidden', () => {
    expect(ids(TEMPLATES.map((t) => t.id), 'U1')).toHaveLength(7);
  });
});

describe('names', () => {
  it('drops the weekday outside the standard week', () => {
    const u1 = TEMPLATES.find((t) => t.id === 'U1')!;
    expect(workoutName(u1, DEFAULT_PROGRAM_FORMAT)).toBe('Monday — Upper (Full)');
    expect(workoutName(u1, rotation)).toBe('Upper (Full)');
    expect(rotationLetter(0)).toBe('A');
    expect(rotationLetter(6)).toBe('G');
  });
});

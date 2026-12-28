import { mesocyclePosition, type MesocycleConfig, type MesocyclePosition } from './mesocycle';
import { effectiveHidden, formatOn, plannedSlot, type FormatChange } from './programFormat';
import { isoWeekOf, startOfWeekIso } from './stats';
import { addDaysIso } from './time';
import type { CardioLog, SessionLog, SessionTemplate, SetLog, TemplateId } from './types';

export type ScheduleStatus = 'completed' | 'today' | 'upcoming' | 'missed' | 'partial' | 'skipped';

export type ScheduleWorkoutRow = {
  kind: 'workout';
  date: string; // ISO yyyy-mm-dd
  template: SessionTemplate;
  status: ScheduleStatus;
  sessionId?: string;
};

export type ScheduleRow = ScheduleWorkoutRow | { kind: 'cardio'; date: string; status: ScheduleStatus };

export type ScheduleWeek = {
  weekIndex: number; // 1-based, Week 1 = current ISO week (legacy fallback label)
  weekLabel: string; // ISO week label e.g. 2026-W17
  weekStart: string; // ISO date of Monday
  weekEnd: string; // ISO date of Sunday
  rows: ScheduleRow[];
  meso: MesocyclePosition | null;
};

/** Whether planned cardio was done on a date. A work shift is activity, not a cardio session. */
export function cardioDoneOn(cardio: CardioLog[], date: string): boolean {
  return cardio.some((c) => c.date === date && c.type !== 'occupational');
}

/**
 * This week and the ones after it, day by day. Each day follows the format in
 * force on that date, so switching never marks earlier days as missed.
 */
export function buildSchedule(input: {
  templates: SessionTemplate[];
  sessions: SessionLog[];
  sets: SetLog[];
  cardio: CardioLog[];
  changes: FormatChange[];
  hidden: readonly string[];
  today: string;
  weeks: number;
  meso: MesocycleConfig | undefined;
}): ScheduleWeek[] {
  const { sessions, sets, cardio, changes, today, meso } = input;
  const templates = input.templates.filter((t) => t.id !== 'QUICK');
  const hidden = effectiveHidden(templates, input.hidden);
  const templateById = new Map<string, SessionTemplate>(templates.map((t) => [t.id, t]));
  const sessionsByKey = new Map(sessions.map((s) => [`${s.date}:${s.templateId}`, s]));
  const sessionsWithSets = new Set(sets.map((x) => x.sessionLogId));

  const plannedStatus = (date: string): ScheduleStatus =>
    date === today ? 'today' : date < today ? 'missed' : 'upcoming';

  function workoutRow(date: string, id: TemplateId): ScheduleWorkoutRow[] {
    const template = templateById.get(id);
    if (!template) return [];
    const session = sessionsByKey.get(`${date}:${id}`);
    let status = plannedStatus(date);
    if (session?.sessionStatus === 'skipped') status = 'skipped';
    else if (session?.completedAt) status = 'completed';
    else if (date !== today && session && sessionsWithSets.has(session.id)) status = 'partial';
    return [{ kind: 'workout', date, template, status, sessionId: session?.id }];
  }

  function rowsOn(date: string): ScheduleRow[] {
    const format = formatOn(changes, date);
    if (format.format === 'standard') {
      const weekday = new Date(`${date}T12:00:00`).getDay();
      return templates.filter((t) => t.dayOfWeek === weekday).flatMap((t) => workoutRow(date, t.id));
    }
    const finished = templates.flatMap((t) => workoutRow(date, t.id)).filter((r) => r.status === 'completed');
    // The loop has no dates, so only finished workouts belong to a day.
    if (format.format === 'rotation') return finished;

    const slot = plannedSlot(format, date, hidden, sessions);
    if (slot === 'rest') return finished;
    if (slot !== 'cardio') return [...workoutRow(date, slot), ...finished.filter((r) => r.template.id !== slot)];
    const done = cardioDoneOn(cardio, date);
    // A workout done instead of cardio replaces it.
    if (!done && finished.length > 0) return finished;
    return [{ kind: 'cardio', date, status: done ? 'completed' : plannedStatus(date) }, ...finished];
  }

  const thisMonday = startOfWeekIso(isoWeekOf(today));
  return Array.from({ length: input.weeks }, (_, i) => {
    const weekStart = addDaysIso(thisMonday, i * 7);
    return {
      weekIndex: i + 1,
      weekLabel: isoWeekOf(weekStart),
      weekStart,
      weekEnd: addDaysIso(weekStart, 6),
      rows: Array.from({ length: 7 }, (_, d) => addDaysIso(weekStart, d)).flatMap(rowsOn),
      meso: meso ? mesocyclePosition(weekStart, meso) : null,
    };
  });
}

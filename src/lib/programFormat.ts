import { defaultTemplateForLocalDate } from './seed';
import { addDaysIso } from './time';
import type { SessionLog, SessionTemplate, TemplateId } from './types';

/**
 * How training is organized (task 024): a weekday plan, an A/B/C loop with no
 * dates, or an upper/lower week with cardio days. Pure rules only; reading and
 * saving the choice is in `programFormatStore.ts`.
 */

export type WorkoutId = Exclude<TemplateId, 'QUICK'>;
export type DaySlot = WorkoutId | 'cardio' | 'rest';

export type ProgramFormat = {
  format: 'standard' | 'rotation' | 'cardioWeek';
  /** The loop, in order. Each workout at most once; never empty. */
  rotation: WorkoutId[];
  /** Monday first, always 7. */
  week: DaySlot[];
};

/** The format in force from a local date (YYYY-MM-DD) until the next change. */
export type FormatChange = { from: string; value: ProgramFormat };

export type DaySuggestion =
  | { kind: 'workout'; templateId: WorkoutId }
  | { kind: 'cardio' | 'rest'; nextWorkout: WorkoutId | null };

export const WORKOUT_IDS: readonly WorkoutId[] = ['U1', 'L1', 'U2', 'L2', 'U3', 'L3', 'S1'];

export const DEFAULT_PROGRAM_FORMAT: ProgramFormat = {
  format: 'standard',
  rotation: ['U1', 'L1', 'U2', 'L2', 'U3', 'L3'],
  week: ['U1', 'L1', 'cardio', 'U2', 'L2', 'cardio', 'rest'],
};

function isWorkoutId(v: unknown): v is WorkoutId {
  return (WORKOUT_IDS as readonly unknown[]).includes(v);
}

function isDaySlot(v: unknown): v is DaySlot {
  return v === 'cardio' || v === 'rest' || isWorkoutId(v);
}

/** A stored value, with anything missing or unreadable replaced by the default. */
export function parseProgramFormat(value: unknown): ProgramFormat {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof ProgramFormat, unknown>>;
  const rotation = Array.isArray(v.rotation) ? [...new Set(v.rotation.filter(isWorkoutId))] : [];
  const week = Array.isArray(v.week) && v.week.length === 7 && v.week.every(isDaySlot) ? v.week : null;
  return {
    format: v.format === 'rotation' || v.format === 'cardioWeek' ? v.format : 'standard',
    rotation: rotation.length > 0 ? rotation : DEFAULT_PROGRAM_FORMAT.rotation,
    week: week ?? DEFAULT_PROGRAM_FORMAT.week,
  };
}

export function formatOn(changes: FormatChange[], date: string): ProgramFormat {
  let current: FormatChange | undefined;
  for (const change of changes) {
    if (change.from <= date && (!current || change.from >= current.from)) current = change;
  }
  return current?.value ?? DEFAULT_PROGRAM_FORMAT;
}

/** Hiding every workout counts as hiding none, as on Today. */
export function effectiveHidden(templates: SessionTemplate[], hidden: readonly string[]): readonly string[] {
  return templates.some((t) => t.id !== 'QUICK' && !hidden.includes(t.id)) ? hidden : [];
}

/** The workouts offered on Today. The suggested one always shows, even if it was hidden after training it. */
export function selectableTemplates(
  templates: SessionTemplate[],
  hidden: readonly string[],
  suggested: WorkoutId,
): SessionTemplate[] {
  const off = effectiveHidden(templates, hidden);
  return templates.filter((t) => t.id !== 'QUICK' && (!off.includes(t.id) || t.id === suggested));
}

/** The loop without hidden workouts, or the whole loop if that would empty it. */
export function visibleRotation(rotation: WorkoutId[], hidden: readonly string[]): WorkoutId[] {
  const visible = rotation.filter((id) => !hidden.includes(id));
  return visible.length > 0 ? visible : rotation;
}

function isFinished(s: SessionLog): boolean {
  return s.completedAt != null && s.sessionStatus !== 'skipped';
}

/** The workout after the last finished one in the loop. Nothing else moves it. */
export function rotationState(
  loop: WorkoutId[],
  sessions: SessionLog[],
): { next: WorkoutId; last: { templateId: WorkoutId; date: string } | null } {
  let last: SessionLog | undefined;
  for (const s of sessions) {
    if (!isFinished(s) || !(loop as TemplateId[]).includes(s.templateId)) continue;
    const later = !last || s.date > last.date || (s.date === last.date && s.completedAt! > last.completedAt!);
    if (later) last = s;
  }
  if (!last) return { next: loop[0], last: null };
  const templateId = last.templateId as WorkoutId;
  return {
    next: loop[(loop.indexOf(templateId) + 1) % loop.length],
    last: { templateId, date: last.date },
  };
}

/** What the upper/lower + cardio week plans on a date. A hidden workout becomes rest. */
export function slotOn(format: ProgramFormat, date: string, hidden: readonly string[]): DaySlot {
  const mondayFirst = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
  const slot = format.week[mondayFirst];
  return hidden.includes(slot) ? 'rest' : slot;
}

/**
 * The week's plan for a date, after counting a workout done early: doing the next workout on a
 * cardio or rest day uses up its planned day, which becomes rest.
 */
export function plannedSlot(
  format: ProgramFormat,
  date: string,
  hidden: readonly string[],
  sessions: SessionLog[],
): DaySlot {
  const slot = slotOn(format, date, hidden);
  if (slot === 'cardio' || slot === 'rest') return slot;
  for (let i = 1; i < 7; i++) {
    const earlier = addDaysIso(date, -i);
    const earlierSlot = slotOn(format, earlier, hidden);
    if (earlierSlot !== 'cardio' && earlierSlot !== 'rest') break;
    if (sessions.some((s) => s.date === earlier && s.templateId === slot && isFinished(s))) return 'rest';
  }
  return slot;
}

/** The workout already under way or finished on a date, latest first. */
function trainedOn(sessions: SessionLog[], date: string): WorkoutId | null {
  let latest: { templateId: WorkoutId; at: string } | null = null;
  for (const s of sessions) {
    const at = s.completedAt ?? s.startedAt;
    if (s.date !== date || !at || s.sessionStatus === 'skipped' || !isWorkoutId(s.templateId)) continue;
    if (!latest || at > latest.at) latest = { templateId: s.templateId, at };
  }
  return latest?.templateId ?? null;
}

export function suggestForDate(input: {
  format: ProgramFormat;
  templates: SessionTemplate[];
  hidden: readonly string[];
  sessions: SessionLog[];
  date: string;
}): DaySuggestion {
  const { format, templates, sessions, date } = input;
  const hidden = effectiveHidden(templates, input.hidden);

  if (format.format === 'standard') {
    const visible = templates.filter((t) => t.id !== 'QUICK' && !hidden.includes(t.id));
    const { id } = defaultTemplateForLocalDate(visible, new Date(`${date}T12:00:00`));
    return { kind: 'workout', templateId: id as WorkoutId };
  }

  // Finishing a workout must not swap the page to the next one the same day.
  const trained = trainedOn(sessions, date);
  if (trained) return { kind: 'workout', templateId: trained };

  if (format.format === 'rotation') {
    const { next } = rotationState(visibleRotation(format.rotation, hidden), sessions);
    return { kind: 'workout', templateId: next };
  }

  const slot = plannedSlot(format, date, hidden, sessions);
  if (slot !== 'cardio' && slot !== 'rest') return { kind: 'workout', templateId: slot };
  for (let i = 1; i <= 7; i++) {
    const later = plannedSlot(format, addDaysIso(date, i), hidden, sessions);
    if (later !== 'cardio' && later !== 'rest') return { kind: slot, nextWorkout: later };
  }
  return { kind: slot, nextWorkout: null };
}

/** The workout to have ready: today's, or the next one on a cardio or rest day. */
export function suggestedWorkout(s: DaySuggestion): WorkoutId | null {
  return s.kind === 'workout' ? s.templateId : s.nextWorkout;
}

/** 0 -> "A" */
export function rotationLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Template names start with their standard weekday, which is wrong in any other format. */
export function workoutName(template: SessionTemplate, format: ProgramFormat): string {
  if (format.format === 'standard') return template.name;
  return template.name.split('—')[1]?.trim() || template.name;
}

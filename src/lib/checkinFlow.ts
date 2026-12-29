/**
 * Pure logic for the Check in / Train entry flow (task 006).
 * Decides which question tiers to ask and applies the pain cap to a mode recommendation.
 * No I/O, no UI.
 */
import { format } from 'date-fns';
import { INJURY_SITE_KEYS, labelForSiteKey, type InjurySiteKey } from '@/lib/injurySites';
import { recommendMode, type ReadinessRecommendation } from '@/lib/recommendMode';
import type { ReadinessLog, SessionLog, StressLog } from '@/lib/types';

/** A Core check-in younger than this is reused on the Train path. */
export const CHECKIN_FRESH_MS = 4 * 60 * 60 * 1000;

/** The fields of a check-in (`StressLog`) row this module reads. Full `StressLog` rows can be passed. */
export type CheckinLike = Pick<
  StressLog,
  'loggedAt' | 'mood' | 'energy' | 'focus' | 'mentalQuickness' | 'irritability' | 'anxiety' | 'hunger' | 'schoolLoad' | 'sleepHours'
>;

export type CheckinFlowMode = 'checkin' | 'train';

export type QuestionsNeeded = {
  core: boolean;
  /** Any Daily question is needed (sleep or school load). */
  daily: boolean;
  /** Sleep hours not yet logged today, on a check-in or as sleep and wake times. */
  sleep: boolean;
  /** School load not yet logged today. */
  schoolLoad: boolean;
  training: boolean;
};

function loggedAtMs(row: CheckinLike): number {
  return new Date(row.loggedAt).getTime();
}

/** Local calendar day (yyyy-MM-dd), same as `todayIso()` in time.ts. Not UTC. */
function localDay(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

/**
 * A row counts as a Core check-in only if it has every Core answer (mood, energy, focus,
 * mental quickness, irritability, anxiety, hunger). Older rows without them don't count.
 */
function hasCore(row: CheckinLike): boolean {
  return (
    row.mood != null &&
    row.energy != null &&
    row.focus != null &&
    row.mentalQuickness != null &&
    row.irritability != null &&
    row.anxiety != null &&
    row.hunger != null
  );
}

/**
 * Which question tiers to show.
 * Core freshness is a rolling 4 h window (strict: exactly 4 h old is stale).
 * Daily (sleep, school load) is once per local calendar day of `now`, each tracked separately;
 * rows from other local days are ignored.
 * @param todaysCheckins recent check-in rows; extra rows from other days are safe to pass.
 * @param timedSleepHours today's total from the Sleep last night card, when both times are in.
 */
export function questionsNeeded({
  now,
  mode,
  todaysCheckins,
  timedSleepHours,
}: {
  now: Date;
  mode: CheckinFlowMode;
  todaysCheckins: readonly CheckinLike[];
  timedSleepHours?: number;
}): QuestionsNeeded {
  const nowMs = now.getTime();
  const freshCore = todaysCheckins.some(
    (row) => hasCore(row) && nowMs - loggedAtMs(row) < CHECKIN_FRESH_MS,
  );
  const sleep = timedSleepHours === undefined && latestSleepToday(todaysCheckins, now) === undefined;
  const schoolLoad = latestSchoolLoadToday(todaysCheckins, now) === undefined;
  return {
    core: mode === 'checkin' || !freshCore,
    daily: sleep || schoolLoad,
    sleep,
    schoolLoad,
    training: mode === 'train',
  };
}

/** Most recently logged row that has `key`; when `now` is given, only rows on its local day count. */
function latestWith<K extends 'sleepHours' | 'schoolLoad'>(
  rows: readonly CheckinLike[],
  key: K,
  now?: Date,
): CheckinLike[K] | undefined {
  const today = now ? localDay(now) : undefined;
  let best: CheckinLike | undefined;
  for (const row of rows) {
    if (row[key] == null) continue;
    if (today && localDay(new Date(row.loggedAt)) !== today) continue;
    if (!best || loggedAtMs(row) > loggedAtMs(best)) best = row;
  }
  return best?.[key];
}

/**
 * Sleep hours from the most recently logged check-in that has sleep, if any.
 * When `now` is given, only rows on the same local calendar day as `now` count.
 */
export function latestSleepToday(
  todaysCheckins: readonly CheckinLike[],
  now?: Date,
): number | undefined {
  return latestWith(todaysCheckins, 'sleepHours', now);
}

/** School load from the most recent check-in today that has it (local day of `now`). */
export function latestSchoolLoadToday(
  todaysCheckins: readonly CheckinLike[],
  now: Date,
): 0 | 1 | 2 | 3 | undefined {
  return latestWith(todaysCheckins, 'schoolLoad', now);
}

/** Offer the thought record / overwhelm protocol when mood ≤ 2 or anxiety ≥ 4. */
export function shouldOfferSupport({ mood, anxiety }: { mood?: number; anxiety?: number }): boolean {
  return (mood != null && mood <= 2) || (anxiety != null && anxiety >= 4);
}

function isInjurySiteKey(site: string): site is InjurySiteKey {
  return (INJURY_SITE_KEYS as readonly string[]).includes(site);
}

/**
 * Pain = yes caps the mode at `light` (skip stays skip) and adds a note naming the site.
 * Returns the input unchanged when `painSite` is absent or empty. Starting rule; adjust after real use.
 */
export function applyPainCap(
  rec: ReadinessRecommendation,
  painSite: string | undefined,
): ReadinessRecommendation {
  if (!painSite) return rec;
  const label = isInjurySiteKey(painSite) ? labelForSiteKey(painSite) : painSite;
  const painNote = `Pain reported: ${label} — work around it.`;
  const note = rec.note ? `${rec.note} · ${painNote}` : painNote;
  if (rec.mode === 'standard') {
    return { mode: 'light', reason: 'Pain reported — capped at a light day.', note };
  }
  return { ...rec, note };
}

/** Tags offered on the check-in sheet. Stored as free text; this list is UI only. */
export const CHECKIN_TAGS = ['school', 'work', 'sleep', 'Sarah'] as const;

export type Scale5 = 1 | 2 | 3 | 4 | 5;

export type CoreAnswers = {
  mood: Scale5;
  energy: Scale5;
  focus: Scale5;
  mentalQuickness: Scale5;
  irritability: Scale5;
  anxiety: Scale5;
  hunger: Scale5;
};

/**
 * Build the `stress_logs` row for a check-in. `date` is the local calendar day of `now`.
 * workDay is set from the work tag so the recovery score keeps working. Kids day has its own card (`kidsDay.ts`).
 */
export function buildCheckinRow({
  id,
  now,
  core,
  schoolLoad,
  sleepHours,
  note,
  tags = [],
}: {
  id: string;
  now: Date;
  core: CoreAnswers;
  /** Daily question (once per local day), 0–3. */
  schoolLoad?: 0 | 1 | 2 | 3;
  sleepHours?: number;
  note?: string;
  tags?: readonly string[];
}): StressLog {
  const comment = note?.trim();
  const uniqueTags = [...new Set(tags)];
  return {
    id,
    date: localDay(now),
    loggedAt: now.toISOString(),
    mood: core.mood,
    energy: core.energy,
    focus: core.focus,
    mentalQuickness: core.mentalQuickness,
    irritability: core.irritability,
    anxiety: core.anxiety,
    hunger: core.hunger,
    ...(schoolLoad != null ? { schoolLoad } : {}),
    ...(sleepHours != null ? { sleepHours } : {}),
    ...(comment ? { comment } : {}),
    ...(uniqueTags.length > 0 ? { tags: uniqueTags } : {}),
    ...(uniqueTags.includes('work') ? { workDay: true } : {}),
  };
}

export type TrainingAnswers = {
  soreness: Scale5;
  /** "Want to train"; saved as `motivation`. */
  motivation: Scale5;
  /** Injury site key when pain = yes; undefined when no pain. */
  painSite?: string;
};

/**
 * Readiness row + mode recommendation for the Train path.
 * `sleepHours` is the value just entered, or today's logged sleep when the Daily tier was skipped.
 * `existing` is this session's readiness row, if one exists (e.g. HRV or nap logged on Daily Check-In):
 * its other fields are kept, and its HRV / school load feed `recommendMode()` as before.
 */
export function buildTrainReadiness({
  session,
  now,
  sleepHours,
  sleepInterruptions,
  napDurationMin,
  napTiming,
  training,
  existing,
  schoolLoad,
}: {
  session: Pick<SessionLog, 'id' | 'date'>;
  now: Date;
  sleepHours: number;
  sleepInterruptions?: number;
  napDurationMin?: number;
  napTiming?: 'early' | 'late';
  training: TrainingAnswers;
  existing?: ReadinessLog;
  /** Today's school load (from the check-in); overrides any on `existing`. */
  schoolLoad?: 0 | 1 | 2 | 3;
}): { readiness: ReadinessLog; recommendation: ReadinessRecommendation } {
  const load = schoolLoad ?? existing?.schoolLoad;
  const opts =
    existing?.hrvRmssd != null || existing?.hrvSkipped != null || load != null
      ? {
          hrvRmssd: existing?.hrvSkipped ? undefined : existing?.hrvRmssd,
          hrvSkipped: existing?.hrvSkipped,
          schoolLoad: load,
        }
      : undefined;
  const recommendation = applyPainCap(
    recommendMode(sleepHours, training.soreness, training.motivation, opts),
    training.painSite,
  );
  const readiness: ReadinessLog = {
    ...existing,
    id: `readiness-${session.id}`,
    sessionLogId: session.id,
    date: session.date,
    sleepHours,
    soreness: training.soreness,
    motivation: training.motivation,
    createdAt: now.toISOString(),
  };
  if (sleepInterruptions != null) readiness.sleepInterruptions = sleepInterruptions;
  // Same convention as the old readiness form: 0 (none) is stored as absent.
  if (load) readiness.schoolLoad = load;
  else delete readiness.schoolLoad;
  // napDurationMin undefined = not asked (keep existing); 0 = no nap (clear).
  if (napDurationMin != null) {
    if (napDurationMin > 0) {
      readiness.napDurationMin = napDurationMin;
      readiness.napTiming = napTiming ?? 'early';
    } else {
      delete readiness.napDurationMin;
      delete readiness.napTiming;
    }
  }
  if (training.painSite) readiness.painSite = training.painSite;
  else delete readiness.painSite;
  return { readiness, recommendation };
}

/**
 * One-line status under the Today buttons, e.g. "Last check-in 8:10am · mood 3 · energy 2 · L1 standard".
 * Uses the latest check-in on the local day of `now` that has mood (old stress-only rows are skipped).
 */
export function checkinStatusLine({
  todaysCheckins,
  now,
  templateLabel,
  mode,
  offDay,
}: {
  todaysCheckins: readonly CheckinLike[];
  now: Date;
  templateLabel: string;
  mode: SessionLog['mode'];
  /** "Cardio day" or "Rest day", shown instead of the workout. */
  offDay?: string | null;
}): string {
  const today = localDay(now);
  let latest: CheckinLike | undefined;
  for (const row of todaysCheckins) {
    if (row.mood == null) continue;
    if (localDay(new Date(row.loggedAt)) !== today) continue;
    if (!latest || loggedAtMs(row) >= loggedAtMs(latest)) latest = row;
  }
  const plan = offDay ?? `${templateLabel} ${mode}`;
  if (!latest) return `No check-in yet today · ${plan}`;
  const time = format(new Date(latest.loggedAt), 'h:mmaaa');
  const energy = latest.energy != null ? ` · energy ${latest.energy}` : '';
  return `Last check-in ${time} · mood ${latest.mood}${energy} · ${plan}`;
}

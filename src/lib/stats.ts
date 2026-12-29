import { format, getISOWeek, getISOWeekYear, parseISO, subDays } from 'date-fns';
import {
  bodyweightLbForSessionVolume,
  effectiveP1AssistedConcentricLoadLb,
  effectiveP1BodyweightLoadLb,
  readinessBySessionId,
  strengthVolumeLbForSet,
} from './p1AssistedVolume';
import type {
  BodyMeasurementLog,
  BodyweightLog,
  CardioLog,
  Lift,
  MindfulnessLog,
  MovementPattern,
  MuscleGroup,
  ReadinessLog,
  SessionLog,
  SetLog,
  TemplateId,
  WatchFlag,
} from './types';

function sideRankForSort(s: SetLog): number {
  return s.side === 'L' ? 0 : s.side === 'R' ? 1 : 2;
}

/** Global chronological order for PR replay (matches multi-session days + per-side). */
export function sortSetsChronologically(sets: SetLog[], sessions: SessionLog[]): SetLog[] {
  const sessionDate = new Map(sessions.map((x) => [x.id, x.date]));
  return [...sets].sort((a, b) => {
    const da = sessionDate.get(a.sessionLogId) ?? '';
    const db = sessionDate.get(b.sessionLogId) ?? '';
    if (da !== db) return da < db ? -1 : da > db ? 1 : 0;
    if (a.sessionLogId !== b.sessionLogId) return a.sessionLogId < b.sessionLogId ? -1 : 1;
    if (a.setIndex !== b.setIndex) return a.setIndex - b.setIndex;
    return sideRankForSort(a) - sideRankForSort(b);
  });
}

/** Epley estimated 1RM. */
export function est1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  return weight * (1 + reps / 30);
}

export function isoWeekOf(dateIso: string): string {
  const d = parseISO(dateIso);
  const wk = getISOWeek(d).toString().padStart(2, '0');
  return `${getISOWeekYear(d)}-W${wk}`;
}

export function startOfWeekIso(weekStr: string): string {
  // weekStr like "2026-W17" — return ISO date of Monday.
  const [y, w] = weekStr.split('-W').map((s) => parseInt(s, 10));
  // pick a Thursday in that ISO week then snap to Monday
  const jan4 = new Date(y, 0, 4);
  const jan4Day = jan4.getDay() || 7; // Mon=1..Sun=7
  const week1Monday = new Date(jan4);
  week1Monday.setDate(jan4.getDate() - (jan4Day - 1));
  const target = new Date(week1Monday);
  target.setDate(week1Monday.getDate() + (w - 1) * 7);
  return target.toISOString().slice(0, 10);
}

export type LiftSessionPoint = {
  /** Session date (YYYY-MM-DD). */
  date: string;
  templateId: string;
  /** Top set: heaviest weight × any reps. */
  topWeight: number;
  topReps: number;
  /** Best estimated 1RM across all sets in the session. */
  best1RM: number;
  /** Total volume (sum of weight × reps across all completed sets). */
  volume: number;
  /** All sets formatted (for tooltips). */
  setsLabel: string;
  /** True if any set was non-completed. */
  hasIncomplete: boolean;
};

export function buildLiftHistory(
  liftId: string,
  sets: SetLog[],
  sessions: SessionLog[],
  bodyweightLogs: BodyweightLog[] = [],
  readinessLogs: ReadinessLog[] = [],
): LiftSessionPoint[] {
  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const bySession = new Map<string, SetLog[]>();
  for (const s of sets) {
    if (s.liftId !== liftId) continue;
    const arr = bySession.get(s.sessionLogId) ?? [];
    arr.push(s);
    bySession.set(s.sessionLogId, arr);
  }
  const rxBySession = readinessBySessionId(readinessLogs);
  const isAssisted = liftId === 'p1_assisted';
  const isBodyweightPullup = liftId === 'p1_bw';
  const out: LiftSessionPoint[] = [];
  for (const [sid, ss] of bySession) {
    const session = sessionMap.get(sid);
    if (!session) continue;
    const completed = ss.filter((x) => x.status === 'completed');
    if (completed.length === 0) continue;
    const bw = (isAssisted || isBodyweightPullup)
      ? bodyweightLbForSessionVolume(session, rxBySession.get(sid), bodyweightLogs)
      : undefined;
    if (isAssisted && bw == null) continue;

    let topWeight = 0;
    let topReps = 0;
    let best1RM = 0;
    let volume = 0;
    for (const x of completed) {
      const loadForStats = isAssisted && bw != null
        ? effectiveP1AssistedConcentricLoadLb(x.weight, bw)
        : isBodyweightPullup && bw != null
          ? effectiveP1BodyweightLoadLb(x.weight, bw)
          : x.weight;
      const e = est1RM(loadForStats, x.reps);
      if (loadForStats > topWeight || (loadForStats === topWeight && x.reps > topReps)) {
        topWeight = loadForStats;
        topReps = x.reps;
      }
      if (e > best1RM) best1RM = e;
      if (isAssisted && bw != null) {
        volume += effectiveP1AssistedConcentricLoadLb(x.weight, bw) * x.reps;
      } else if (isBodyweightPullup && bw != null) {
        volume += effectiveP1BodyweightLoadLb(x.weight, bw) * x.reps;
      } else if (x.weight > 0) {
        volume += x.weight * x.reps;
      }
    }
    out.push({
      date: session.date,
      templateId: session.templateId,
      topWeight,
      topReps,
      best1RM,
      volume,
      setsLabel: ss.sort((a, b) => a.setIndex - b.setIndex).map((x) => `${x.weight}×${x.reps}${x.status === 'completed' ? '' : '*'}`).join(', '),
      hasIncomplete: ss.some((x) => x.status !== 'completed'),
    });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export type WeekSummary = {
  week: string;
  weekStart: string;
  sessionsCompleted: number;
  totalVolume: number;
  cardioMin: number;
  /** Sum of mindfulness `durationMin` for the ISO week (`mindfulness_logs`). */
  mindfulnessMin: number;
  watchFlagCounts: Record<WatchFlag, number>;
  /** Per-lift top set this week (heaviest weight). */
  topSets: Array<{ liftId: string; liftName: string; weight: number; reps: number; date: string }>;
  modeCounts: { standard: number; light: number; skip: number; deload: number };
};

export function buildWeeklySummaries(
  sessions: SessionLog[],
  sets: SetLog[],
  cardio: CardioLog[],
  lifts: Lift[],
  readiness: ReadinessLog[],
  bodyweightLogs: BodyweightLog[] = [],
  mindfulnessLogs: MindfulnessLog[] = [],
): WeekSummary[] {
  const liftMap = new Map(lifts.map((l) => [l.id, l]));
  const rxBySession = readinessBySessionId(readiness);
  const setsBySession = new Map<string, SetLog[]>();
  for (const s of sets) {
    const arr = setsBySession.get(s.sessionLogId) ?? [];
    arr.push(s);
    setsBySession.set(s.sessionLogId, arr);
  }

  const weekMap = new Map<string, WeekSummary>();
  const ensure = (week: string): WeekSummary => {
    let w = weekMap.get(week);
    if (!w) {
      w = {
        week,
        weekStart: startOfWeekIso(week),
        sessionsCompleted: 0,
        totalVolume: 0,
        cardioMin: 0,
        mindfulnessMin: 0,
        watchFlagCounts: { erectors: 0, elbow: 0, shoulder: 0 },
        topSets: [],
        modeCounts: { standard: 0, light: 0, skip: 0, deload: 0 },
      };
      weekMap.set(week, w);
    }
    return w;
  };

  for (const s of sessions) {
    const wk = isoWeekOf(s.date);
    const w = ensure(wk);
    if (s.completedAt) w.sessionsCompleted++;
    if (s.deload) w.modeCounts.deload++;
    if (s.mode === 'standard') w.modeCounts.standard++;
    if (s.mode === 'light') w.modeCounts.light++;
    if (s.mode === 'skip') w.modeCounts.skip++;
    for (const f of s.watchFlags) w.watchFlagCounts[f]++;

    const ss = setsBySession.get(s.id) ?? [];
    const bw = bodyweightLbForSessionVolume(s, rxBySession.get(s.id), bodyweightLogs);
    const topByLift = new Map<string, SetLog>();
    for (const x of ss) {
      if (x.status !== 'completed') continue;
      const lift = liftMap.get(x.liftId);
      w.totalVolume += strengthVolumeLbForSet(x, lift, bw);
      const cur = topByLift.get(x.liftId);
      const topLoad =
        lift?.id === 'p1_assisted' && bw != null
          ? effectiveP1AssistedConcentricLoadLb(x.weight, bw)
          : lift?.id === 'p1_bw' && bw != null
            ? effectiveP1BodyweightLoadLb(x.weight, bw)
          : x.weight;
      const curLoad = cur
        ? (liftMap.get(cur.liftId)?.id === 'p1_assisted' && bw != null
            ? effectiveP1AssistedConcentricLoadLb(cur.weight, bw)
            : liftMap.get(cur.liftId)?.id === 'p1_bw' && bw != null
              ? effectiveP1BodyweightLoadLb(cur.weight, bw)
            : cur.weight)
        : -1;
      if (
        !cur
        || topLoad > curLoad
        || (topLoad === curLoad && x.reps > cur.reps)
      ) {
        topByLift.set(x.liftId, x);
      }
    }
    for (const [liftId, top] of topByLift) {
      const lift = liftMap.get(liftId);
      if (!lift || lift.equipment === 'cardio' || lift.equipment === 'time') continue;
      const displayWeight =
        lift.id === 'p1_assisted' && bw != null
          ? effectiveP1AssistedConcentricLoadLb(top.weight, bw)
          : lift.id === 'p1_bw' && bw != null
            ? effectiveP1BodyweightLoadLb(top.weight, bw)
          : top.weight;
      // keep the heaviest of the week per lift
      const existing = w.topSets.find((t) => t.liftId === liftId);
      if (
        !existing
        || displayWeight > existing.weight
        || (displayWeight === existing.weight && top.reps > existing.reps)
      ) {
        const filtered = w.topSets.filter((t) => t.liftId !== liftId);
        filtered.push({ liftId, liftName: lift.name, weight: displayWeight, reps: top.reps, date: s.date });
        w.topSets = filtered;
      }
    }
  }

  for (const c of cardio) {
    const wk = isoWeekOf(c.date);
    ensure(wk).cardioMin += c.durationMin ?? 0;
  }

  for (const m of mindfulnessLogs) {
    const wk = isoWeekOf(m.date);
    ensure(wk).mindfulnessMin += m.durationMin ?? 0;
  }

  return Array.from(weekMap.values()).sort((a, b) => (a.week < b.week ? 1 : -1));
}

// ---------- PRs ----------

export type PRBucket = {
  reps: number;
  weight: number;
  date: string;
  sessionLogId: string;
};

export type LiftPRs = {
  liftId: string;
  /**
   * All-time best per rep value (completed sets). For `p1_assisted`, `weight` is
   * the logged counterweight — **lower is better** (less assistance).
   */
  bestByReps: PRBucket[];
  /** Best estimated 1RM. */
  bestE1RM: { value: number; date: string; weight: number; reps: number } | null;
};

/** Best weight at each rep value (1, 2, …). For `p1_assisted`, best = lowest assistance (when BW logs exist, e1RM uses moved load). */
export function liftPRs(
  liftId: string,
  sets: SetLog[],
  sessions: SessionLog[],
  bodyweightLogs?: BodyweightLog[],
  readinessLogs?: ReadinessLog[],
): LiftPRs {
  const sessionDate = new Map(sessions.map((s) => [s.id, s.date]));
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const rxBySession =
    readinessLogs != null ? readinessBySessionId(readinessLogs) : null;
  const canResolveBw = bodyweightLogs != null && readinessLogs != null;

  const isP1Assisted = liftId === 'p1_assisted';
  const bestPerReps = new Map<number, PRBucket>();
  let bestE1RM: LiftPRs['bestE1RM'] = null;

  const workingWeightsBaseline = sets
    .filter(
      (x) =>
        x.liftId === liftId &&
        x.status === 'completed' &&
        (x.intent ?? 'working') !== 'warmup',
    )
    .map((x) => x.weight ?? 0);
  const maxWorkingWeight =
    workingWeightsBaseline.length >= 3 ? Math.max(...workingWeightsBaseline) : 0;

  for (const s of sets) {
    if (s.liftId !== liftId) continue;
    if (s.status !== 'completed') continue;
    const intent = s.intent ?? 'working';
    if (intent === 'warmup') continue;
    const date = sessionDate.get(s.sessionLogId);
    if (!date) continue;

    if (isP1Assisted) {
      const cur = bestPerReps.get(s.reps);
      if (!cur || s.weight < cur.weight) {
        bestPerReps.set(s.reps, {
          reps: s.reps,
          weight: s.weight,
          date,
          sessionLogId: s.sessionLogId,
        });
      }
      if (canResolveBw) {
        const session = sessionById.get(s.sessionLogId);
        if (session) {
          const bw = bodyweightLbForSessionVolume(session, rxBySession!.get(session.id), bodyweightLogs!);
          if (bw != null && bw > 0) {
            const moved = effectiveP1AssistedConcentricLoadLb(s.weight, bw);
            if (moved > 0) {
              const e = est1RM(moved, s.reps);
              if (!bestE1RM || e > bestE1RM.value) {
                bestE1RM = { value: e, date, weight: s.weight, reps: s.reps };
              }
            }
          }
        }
      }
      continue;
    }

    if (s.weight <= 0) continue;
    if (maxWorkingWeight > 0 && (s.weight ?? 0) <= maxWorkingWeight * 0.5) continue;
    const cur = bestPerReps.get(s.reps);
    if (!cur || s.weight > cur.weight) {
      bestPerReps.set(s.reps, {
        reps: s.reps,
        weight: s.weight,
        date,
        sessionLogId: s.sessionLogId,
      });
    }
    const e = est1RM(s.weight, s.reps);
    if (!bestE1RM || e > bestE1RM.value) {
      bestE1RM = { value: e, date, weight: s.weight, reps: s.reps };
    }
  }
  return {
    liftId,
    bestByReps: Array.from(bestPerReps.values()).sort((a, b) => a.reps - b.reps),
    bestE1RM,
  };
}

/** Detect whether a freshly-logged set establishes a new PR. Compare to the
 *  PR table built from `priorSets` (which must NOT include the new one). */
export function detectPR(
  set: SetLog,
  liftId: string,
  priorSets: SetLog[],
  sessions: SessionLog[],
  bodyweightLogs?: BodyweightLog[],
  readinessLogs?: ReadinessLog[],
): { repPR: boolean; e1rmPR: boolean; previousAtReps?: number } | null {
  if (set.liftId !== liftId) return null;
  if (set.status !== 'completed') return null;

  const prs = liftPRs(liftId, priorSets, sessions, bodyweightLogs, readinessLogs);

  if (liftId === 'p1_assisted') {
    const previousAtReps = prs.bestByReps.find((b) => b.reps === set.reps)?.weight;
    const repPR = previousAtReps === undefined ? true : set.weight < previousAtReps;

    let e1rmPR = false;
    if (bodyweightLogs && readinessLogs) {
      const sessionById = new Map(sessions.map((x) => [x.id, x]));
      const session = sessionById.get(set.sessionLogId);
      if (session) {
        const rxBySession = readinessBySessionId(readinessLogs);
        const bw = bodyweightLbForSessionVolume(session, rxBySession.get(session.id), bodyweightLogs);
        if (bw != null && bw > 0) {
          const moved = effectiveP1AssistedConcentricLoadLb(set.weight, bw);
          const e1rmNow = moved > 0 ? est1RM(moved, set.reps) : 0;
          e1rmPR = e1rmNow > 0 && (!prs.bestE1RM || e1rmNow > prs.bestE1RM.value);
        }
      }
    }

    if (!repPR && !e1rmPR) return null;
    return { repPR, e1rmPR, previousAtReps };
  }

  if (set.weight <= 0) return null;

  const previousAtReps = prs.bestByReps.find((b) => b.reps === set.reps)?.weight;
  const repPR = previousAtReps == null ? true : set.weight > previousAtReps;

  // Double-progression rep PR: same weight achieved at a higher rep count than
  // any prior set at that weight.
  let sameWeightMoreReps = false;
  if (!repPR && set.weight > 0) {
    const bestRepsAtThisWeight = prs.bestByReps
      .filter((b) => b.weight === set.weight)
      .reduce((max, b) => Math.max(max, b.reps), 0);
    sameWeightMoreReps =
      bestRepsAtThisWeight > 0 &&
      set.reps > bestRepsAtThisWeight;
  }

  const isRepPR = repPR || sameWeightMoreReps;
  const e1rmNow = est1RM(set.weight, set.reps);
  const e1rmPR = !prs.bestE1RM || e1rmNow > prs.bestE1RM.value;

  if (!isRepPR && !e1rmPR) return null;
  return { repPR: isRepPR, e1rmPR, previousAtReps };
}

/** Best-ever LISS treadmill speed (mph) and incline (%); independent maxima vs prior completed `liss` sets. */
export function detectLissIntensityPR(
  set: SetLog,
  priorSets: SetLog[],
): {
  speedPR: boolean;
  inclinePR: boolean;
  prevBestSpeed?: number;
  prevBestGrade?: number;
} | null {
  if (set.liftId !== 'liss') return null;
  if (set.status !== 'completed') return null;

  const candidates = priorSets.filter((s) => s.liftId === 'liss' && s.status === 'completed');

  let prevBestSpeed: number | undefined;
  let prevBestGrade: number | undefined;
  for (const s of candidates) {
    if (s.speedMph != null && Number.isFinite(s.speedMph) && s.speedMph > 0) {
      prevBestSpeed = prevBestSpeed == null ? s.speedMph : Math.max(prevBestSpeed, s.speedMph);
    }
    if (s.gradePct != null && Number.isFinite(s.gradePct) && s.gradePct > 0) {
      prevBestGrade = prevBestGrade == null ? s.gradePct : Math.max(prevBestGrade, s.gradePct);
    }
  }

  let speedPR = false;
  let inclinePR = false;

  if (set.speedMph != null && Number.isFinite(set.speedMph) && set.speedMph > 0) {
    speedPR = prevBestSpeed == null || set.speedMph > prevBestSpeed;
  }
  if (set.gradePct != null && Number.isFinite(set.gradePct) && set.gradePct > 0) {
    inclinePR = prevBestGrade == null || set.gradePct > prevBestGrade;
  }

  if (!speedPR && !inclinePR) return null;
  return { speedPR, inclinePR, prevBestSpeed, prevBestGrade };
}

/** One row per set in the session that was a rep-PR and/or e1RM-PR at log time
 *  (same rules as `detectPR`, replayed in global chronological order). */
export type SessionRecapPRItem = {
  setId: string;
  liftId: string;
  liftName: string;
  weight: number;
  reps: number;
  repPR: boolean;
  e1rmPR: boolean;
  speedPR?: boolean;
  inclinePR?: boolean;
  speedMph?: number;
  gradePct?: number;
};

export function sessionRecapPRs(
  sessionId: string,
  sets: SetLog[],
  sessions: SessionLog[],
  lifts: Lift[],
  bodyweightLogs?: BodyweightLog[],
  readinessLogs?: ReadinessLog[],
): SessionRecapPRItem[] {
  const liftMap = new Map(lifts.map((l) => [l.id, l]));
  const ordered = sortSetsChronologically(sets, sessions);
  const prior: SetLog[] = [];
  const out: SessionRecapPRItem[] = [];
  for (const s of ordered) {
    if (s.sessionLogId === sessionId) {
      const lift = liftMap.get(s.liftId);
      if (lift?.id === 'liss') {
        const lip = detectLissIntensityPR(s, prior);
        if (lip && (lip.speedPR || lip.inclinePR)) {
          out.push({
            setId: s.id,
            liftId: s.liftId,
            liftName: lift.name,
            weight: s.weight,
            reps: s.reps,
            repPR: false,
            e1rmPR: false,
            speedPR: lip.speedPR,
            inclinePR: lip.inclinePR,
            speedMph: s.speedMph,
            gradePct: s.gradePct,
          });
        }
      } else if (lift && lift.equipment !== 'cardio' && lift.equipment !== 'time') {
        const pr = detectPR(s, s.liftId, prior, sessions, bodyweightLogs, readinessLogs);
        if (pr) {
          out.push({
            setId: s.id,
            liftId: s.liftId,
            liftName: lift.name,
            weight: s.weight,
            reps: s.reps,
            repPR: pr.repPR,
            e1rmPR: pr.e1rmPR,
          });
        }
      }
    }
    prior.push(s);
  }
  return out;
}

/**
 * Sum of rest between consecutive **logged** sets in a session (`loggedAt`
 * ascending, all lifts). The first set in that order contributes no prior gap.
 * Gaps > 2h are ignored (meal / phone break).
 *
 * When `lifts` is passed, any gap ending on a **completed cardio** set with
 * `repUnit === 'minutes'` has up to `reps` minutes subtracted (treated as active
 * cardio time, not rest — e.g. treadmill block logged once at the end).
 */
export function sessionTotalRestBetweenSetsMs(
  sessionId: string,
  sets: SetLog[],
  lifts?: Lift[],
): number {
  const liftMap = lifts ? new Map(lifts.map((l) => [l.id, l])) : null;
  const sessionSets = sets.filter((s) => s.sessionLogId === sessionId && s.loggedAt);
  if (sessionSets.length < 2) return 0;
  const sideRank = (s: SetLog) => (s.side === 'L' ? 0 : s.side === 'R' ? 1 : 2);
  const ordered = [...sessionSets].sort((a, b) => {
    const ta = Date.parse(a.loggedAt!);
    const tb = Date.parse(b.loggedAt!);
    if (ta !== tb) return ta - tb;
    if (a.liftId !== b.liftId) return a.liftId.localeCompare(b.liftId);
    if (a.setIndex !== b.setIndex) return a.setIndex - b.setIndex;
    return sideRank(a) - sideRank(b);
  });
  const maxGapMs = 2 * 60 * 60 * 1000;
  let total = 0;
  for (let i = 1; i < ordered.length; i++) {
    const gap = Date.parse(ordered[i].loggedAt!) - Date.parse(ordered[i - 1].loggedAt!);
    if (gap <= 0 || gap > maxGapMs) continue;
    let restPart = gap;
    const cur = ordered[i];
    const lift = liftMap?.get(cur.liftId);
    if (
      lift?.equipment === 'cardio'
      && lift.repUnit === 'minutes'
      && cur.status === 'completed'
    ) {
      const workMs = Math.max(0, cur.reps) * 60 * 1000;
      restPart = Math.max(0, gap - Math.min(gap, workMs));
    }
    total += restPart;
  }
  return total;
}

/** Aggregates for the finish / recap screen (one session). */
export type SessionFinishHighlights = {
  completedSetCount: number;
  /** Tonnage (lb): usual `weight × reps`; `p1_assisted` uses (bodyweight − assist) × reps when BW is known. */
  strengthVolumeLb: number;
  distinctLifts: number;
  /** Best Epley e1RM among completed strength sets this session (lb). */
  bestSessionE1RmLb: number;
  /** Heaviest completed strength set by nominal weight (effective moved load for assisted pull-ups). */
  topSet: { liftName: string; weight: number; reps: number } | null;
  reduced: number;
  skipped: number;
  substituted: number;
  /** Sum of inter-set gaps from `sessionTotalRestBetweenSetsMs`. */
  totalRestBetweenSetsMs: number;
};

export function sessionFinishHighlights(
  session: SessionLog,
  sets: SetLog[],
  lifts: Lift[],
  bodyweightLogs: BodyweightLog[] = [],
  readinessLogs: ReadinessLog[] = [],
): SessionFinishHighlights {
  const liftMap = new Map(lifts.map((l) => [l.id, l]));
  const rxBySession = readinessBySessionId(readinessLogs);
  const bw = bodyweightLbForSessionVolume(session, rxBySession.get(session.id), bodyweightLogs);
  const sessionId = session.id;

  let completedSetCount = 0;
  let strengthVolumeLb = 0;
  const liftIds = new Set<string>();
  let bestSessionE1RmLb = 0;
  let topSet: { liftId: string; weight: number; reps: number } | null = null;
  let reduced = 0;
  let skipped = 0;
  let substituted = 0;

  for (const s of sets) {
    if (s.sessionLogId !== sessionId) continue;
    if (s.status === 'reduced') reduced++;
    else if (s.status === 'skipped') skipped++;
    else if (s.status === 'substituted') substituted++;

    if (s.status !== 'completed') continue;
    completedSetCount++;
    liftIds.add(s.liftId);
    const lift = liftMap.get(s.liftId);
    const strength = lift && lift.equipment !== 'cardio' && lift.equipment !== 'time';
    if (!strength || !lift) continue;

    strengthVolumeLb += strengthVolumeLbForSet(s, lift, bw);
    const loadForE1rm =
      lift.id === 'p1_assisted' && bw != null
        ? effectiveP1AssistedConcentricLoadLb(s.weight, bw)
        : lift.id === 'p1_bw' && bw != null
          ? effectiveP1BodyweightLoadLb(s.weight, bw)
        : lift.id === 'p1_assisted'
          ? 0
          : s.weight;
    if (loadForE1rm > 0) {
      const e = est1RM(loadForE1rm, s.reps);
      if (e > bestSessionE1RmLb) bestSessionE1RmLb = e;
    }
    const topLoad =
      lift.id === 'p1_assisted' && bw != null
        ? effectiveP1AssistedConcentricLoadLb(s.weight, bw)
        : lift.id === 'p1_bw' && bw != null
          ? effectiveP1BodyweightLoadLb(s.weight, bw)
        : lift.id === 'p1_assisted'
          ? 0
          : s.weight;
    if (topLoad > 0) {
      if (
        !topSet
        || topLoad > topSet.weight
        || (topLoad === topSet.weight && s.reps > topSet.reps)
      ) {
        topSet = { liftId: s.liftId, weight: topLoad, reps: s.reps };
      }
    }
  }

  const topName = topSet ? (liftMap.get(topSet.liftId)?.name ?? topSet.liftId) : null;
  return {
    completedSetCount,
    strengthVolumeLb,
    distinctLifts: liftIds.size,
    bestSessionE1RmLb: Math.round(bestSessionE1RmLb),
    topSet: topSet && topName ? { liftName: topName, weight: topSet.weight, reps: topSet.reps } : null,
    reduced,
    skipped,
    substituted,
    totalRestBetweenSetsMs: sessionTotalRestBetweenSetsMs(sessionId, sets, lifts),
  };
}

/** Short factual lines for the recap (newest / most important first). */
export function sessionRecapSummaryLines(opts: {
  highlights: SessionFinishHighlights;
  progression: { advanced: number; held: number; skipped: number };
  prCount: number;
  durationMs: number | null;
  templateName: string;
  /** Strength lb per clock hour when session length is known. */
  strengthLbPerHour?: number | null;
  /** When true (e.g. replay), skip progression-related bullets — counts may be stale. */
  omitProgression?: boolean;
}): string[] {
  const lines: string[] = [];
  const h = opts.highlights;
  const p = opts.progression;

  if (opts.durationMs != null) {
    lines.push(`Finished in ${fmtDurationShort(opts.durationMs)}.`);
  }
  if (opts.strengthLbPerHour != null && opts.strengthLbPerHour > 0) {
    lines.push(
      `About ${Math.round(opts.strengthLbPerHour).toLocaleString()} lb of strength volume per clock hour.`,
    );
  }
  if (h.totalRestBetweenSetsMs > 0) {
    lines.push(`About ${fmtDurationShort(h.totalRestBetweenSetsMs)} rest between logged sets.`);
  }
  if (opts.prCount > 0) {
    lines.push(
      opts.prCount === 1
        ? 'One new personal record on the books.'
        : `${opts.prCount} new personal records on the books.`,
    );
  }
  if (!opts.omitProgression && p.advanced > 0) {
    lines.push(
      p.advanced === 1
        ? 'One lift is scheduled heavier next session.'
        : `${p.advanced} lifts move up in weight next session.`,
    );
  }
  if (h.strengthVolumeLb > 0) {
    const v = Math.round(h.strengthVolumeLb).toLocaleString();
    lines.push(`Roughly ${v} lb of strength volume across ${h.completedSetCount} completed sets.`);
  } else if (h.completedSetCount > 0) {
    lines.push(
      `${h.completedSetCount} set${h.completedSetCount === 1 ? '' : 's'} logged${
        h.distinctLifts > 0 ? ` across ${h.distinctLifts} movement${h.distinctLifts === 1 ? '' : 's'}` : ''
      }.`,
    );
  }
  if (h.topSet && lines.length < 6) {
    lines.push(`Heaviest single set: ${h.topSet.liftName} at ${h.topSet.weight} lb × ${h.topSet.reps}.`);
  } else if (h.bestSessionE1RmLb > 0 && lines.length < 6) {
    lines.push(`Session peak estimated 1RM ≈ ${h.bestSessionE1RmLb} lb (Epley).`);
  }
  const mods = h.reduced + h.skipped + h.substituted;
  if (mods > 0 && lines.length < 6) {
    const bits: string[] = [];
    if (h.reduced) bits.push(`${h.reduced} reduced`);
    if (h.skipped) bits.push(`${h.skipped} skipped`);
    if (h.substituted) bits.push(`${h.substituted} substituted`);
    lines.push(`${bits.join(', ')} — adjustments still count.`);
  }
  if (
    !opts.omitProgression &&
    p.held > 0 &&
    p.advanced === 0 &&
    opts.prCount === 0 &&
    lines.length < 6
  ) {
    lines.push('Working weights held steady — solid maintenance work.');
  }
  if (lines.length === 0) {
    lines.push(`${opts.templateName} is in the log. Showing up is the win.`);
  }
  return lines.slice(0, 6);
}

export type PRFeedPrType = '1rm' | 'rep_pr' | 'volume_pr';

/** Chronological list of PRs across all lifts (one entry per (liftId, reps)
 *  PR event in time order). */
export type PRFeedItem = {
  date: string;
  liftId: string;
  liftName: string;
  reps: number;
  weight: number;
  /** Weight that was beaten (if any). */
  previousWeight?: number;
  sessionLogId: string;
  setId: string;
  prType: PRFeedPrType;
};

export function prFeed(sets: SetLog[], sessions: SessionLog[], lifts: Lift[]): PRFeedItem[] {
  const liftMap = new Map(lifts.map((l) => [l.id, l]));
  const sessionDate = new Map(sessions.map((s) => [s.id, s.date]));
  const ordered = sortSetsChronologically(sets, sessions);

  const bestPerLiftReps = new Map<string, number>(); // key = liftId|reps → best weight
  /** Best single-set tonnage (lb×reps) seen so far per lift (standard strength sets only). */
  const maxVolByLift = new Map<string, number>();
  /** `p1_bw` at added load 0: track best unassisted rep count (PR = new max reps). */
  let bestP1BwUnassistedReps = 0;
  const out: PRFeedItem[] = [];
  for (const s of ordered) {
    if (s.status !== 'completed') continue;
    const lift = liftMap.get(s.liftId);
    if (!lift || lift.equipment === 'cardio' || lift.equipment === 'time') continue;
    const date = sessionDate.get(s.sessionLogId);
    if (!date) continue;

    const vol = Math.max(0, s.weight) * Math.max(0, s.reps);
    const prevMaxVol = maxVolByLift.get(s.liftId) ?? 0;

    // Unassisted pull-ups: added load 0; PR feed tracks lifetime max reps.
    if (s.liftId === 'p1_bw' && s.weight === 0) {
      if (s.reps > bestP1BwUnassistedReps) {
        const prevReps = bestP1BwUnassistedReps > 0 ? bestP1BwUnassistedReps : undefined;
        out.push({
          date,
          liftId: s.liftId,
          liftName: lift.name,
          reps: s.reps,
          weight: 0,
          previousWeight: prevReps,
          sessionLogId: s.sessionLogId,
          setId: s.id,
          prType: 'rep_pr',
        });
        bestP1BwUnassistedReps = s.reps;
      }
      continue;
    }

    // P1 assisted: lower counterweight = less band help = better (toward BW / weighted pull-ups).
    if (s.liftId === 'p1_assisted') {
      const key = `${s.liftId}|${s.reps}`;
      const prev = bestPerLiftReps.get(key);
      if (prev == null || s.weight < prev) {
        out.push({
          date,
          liftId: s.liftId,
          liftName: lift.name,
          reps: s.reps,
          weight: s.weight,
          previousWeight: prev,
          sessionLogId: s.sessionLogId,
          setId: s.id,
          prType: 'rep_pr',
        });
        bestPerLiftReps.set(key, s.weight);
      }
      continue;
    }

    if (s.weight <= 0) continue;

    const key = `${s.liftId}|${s.reps}`;
    const prev = bestPerLiftReps.get(key);
    if (prev == null || s.weight > prev) {
      let prType: PRFeedPrType;
      if (s.reps === 1) {
        prType = '1rm';
      } else if (vol > prevMaxVol) {
        prType = 'volume_pr';
      } else {
        prType = 'rep_pr';
      }
      out.push({
        date,
        liftId: s.liftId,
        liftName: lift.name,
        reps: s.reps,
        weight: s.weight,
        previousWeight: prev,
        sessionLogId: s.sessionLogId,
        setId: s.id,
        prType,
      });
      bestPerLiftReps.set(key, s.weight);
    }
    maxVolByLift.set(s.liftId, Math.max(prevMaxVol, vol));
  }
  return out.reverse(); // most recent first
}

// ---------- Muscle group / pattern coverage ----------

export type WeeklyVolumeByGroup = {
  week: string;
  weekStart: string;
  /** sum of (weight × reps) on completed sets, attributed to each muscle
   *  group the lift trains. (Same set can contribute to multiple groups —
   *  this is "stimulating sets / pseudo-volume," not unique work.) */
  volumeByGroup: Partial<Record<MuscleGroup, number>>;
  /** number of completed working sets per group. */
  setsByGroup: Partial<Record<MuscleGroup, number>>;
};

export function buildWeeklyMuscleVolume(
  sessions: SessionLog[],
  sets: SetLog[],
  lifts: Lift[],
  bodyweightLogs: BodyweightLog[] = [],
  readinessLogs: ReadinessLog[] = [],
): WeeklyVolumeByGroup[] {
  const liftMap = new Map(lifts.map((l) => [l.id, l]));
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const rxBySession = readinessBySessionId(readinessLogs);
  const byWeek = new Map<string, WeeklyVolumeByGroup>();

  for (const s of sets) {
    if (s.status !== 'completed') continue;
    const session = sessionById.get(s.sessionLogId);
    if (!session) continue;
    const date = session.date;
    const lift = liftMap.get(s.liftId);
    if (!lift) continue;
    const groups = lift.muscleGroups ?? [];
    if (groups.length === 0) continue;
    const wk = isoWeekOf(date);
    const bw = bodyweightLbForSessionVolume(session, rxBySession.get(s.sessionLogId), bodyweightLogs);

    let bucket = byWeek.get(wk);
    if (!bucket) {
      bucket = {
        week: wk,
        weekStart: startOfWeekIso(wk),
        volumeByGroup: {},
        setsByGroup: {},
      };
      byWeek.set(wk, bucket);
    }

    const vol = strengthVolumeLbForSet(s, lift, bw);
    for (const g of groups) {
      bucket.volumeByGroup[g] = (bucket.volumeByGroup[g] ?? 0) + vol;
      bucket.setsByGroup[g] = (bucket.setsByGroup[g] ?? 0) + 1;
    }
  }

  return Array.from(byWeek.values()).sort((a, b) => (a.week < b.week ? 1 : -1));
}

export type WeeklyPatternCoverage = {
  week: string;
  weekStart: string;
  /** Number of completed working sets per pattern. */
  setsByPattern: Partial<Record<MovementPattern, number>>;
  total: number;
};

export function buildWeeklyPatternCoverage(
  sessions: SessionLog[],
  sets: SetLog[],
  lifts: Lift[],
): WeeklyPatternCoverage[] {
  const liftMap = new Map(lifts.map((l) => [l.id, l]));
  const sessionDate = new Map(sessions.map((s) => [s.id, s.date]));
  const byWeek = new Map<string, WeeklyPatternCoverage>();

  for (const s of sets) {
    if (s.status !== 'completed') continue;
    const date = sessionDate.get(s.sessionLogId);
    if (!date) continue;
    const lift = liftMap.get(s.liftId);
    if (!lift?.pattern) continue;
    const wk = isoWeekOf(date);

    let bucket = byWeek.get(wk);
    if (!bucket) {
      bucket = { week: wk, weekStart: startOfWeekIso(wk), setsByPattern: {}, total: 0 };
      byWeek.set(wk, bucket);
    }
    bucket.setsByPattern[lift.pattern] = (bucket.setsByPattern[lift.pattern] ?? 0) + 1;
    bucket.total += 1;
  }

  return Array.from(byWeek.values()).sort((a, b) => (a.week < b.week ? 1 : -1));
}

// ---------- Bodyweight ----------

export type BodyweightPoint = {
  date: string;
  isoWeek: string;
  bodyweight: number;
  /** Average of the weigh-ins on this day and the 6 calendar days before it. */
  avg7d: number;
};

/** Average of the weigh-ins in the 7 calendar days ending on `date` (YYYY-MM-DD); null when there are none. */
export function bodyweightAverage7d(
  logs: BodyweightLog[],
  date: string,
): { avg: number; count: number } | null {
  const start = format(subDays(parseISO(date), 6), 'yyyy-MM-dd');
  const inWindow = logs.filter((x) => x.date >= start && x.date <= date);
  if (inWindow.length === 0) return null;
  return { avg: inWindow.reduce((s, x) => s + x.bodyweight, 0) / inWindow.length, count: inWindow.length };
}

export function bodyweightSeries(logs: BodyweightLog[]): BodyweightPoint[] {
  const sorted = [...logs].sort((a, b) => (a.date < b.date ? -1 : 1));
  return sorted.map((row) => ({
    date: row.date,
    isoWeek: row.isoWeek,
    bodyweight: row.bodyweight,
    avg7d: bodyweightAverage7d(sorted, row.date)?.avg ?? row.bodyweight,
  }));
}

export type BodyMeasurementPoint = {
  date: string;
  isoWeek: string;
  waist: number;
  abdomen: number;
  hips: number;
  /** 4-entry trailing average of weeks (up to last 4 data points). */
  rollingWaist4w: number;
  rollingAbdomen4w: number;
  rollingHips4w: number;
};

export function bodyMeasurementSeries(logs: BodyMeasurementLog[]): BodyMeasurementPoint[] {
  const sorted = [...logs].sort((a, b) => (a.date < b.date ? -1 : 1));
  const out: BodyMeasurementPoint[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const window = sorted.slice(Math.max(0, i - 3), i + 1);
    const n = window.length;
    const rw = window.reduce((s, x) => s + x.waist, 0) / n;
    const ra = window.reduce((s, x) => s + x.abdomen, 0) / n;
    const rh = window.reduce((s, x) => s + x.hips, 0) / n;
    const row = sorted[i]!;
    out.push({
      date: row.date,
      isoWeek: isoWeekOf(row.date),
      waist: row.waist,
      abdomen: row.abdomen,
      hips: row.hips,
      rollingWaist4w: rw,
      rollingAbdomen4w: ra,
      rollingHips4w: rh,
    });
  }
  return out;
}

// ---------- Readiness ----------

export type WeeklyReadiness = {
  week: string;
  weekStart: string;
  avgSleep: number;
  avgSoreness: number;
  avgMotivation: number;
  count: number;
};

export function buildWeeklyReadiness(readiness: ReadinessLog[]): WeeklyReadiness[] {
  const byWeek = new Map<string, ReadinessLog[]>();
  for (const r of readiness) {
    if (!r.date) continue;
    const wk = isoWeekOf(r.date);
    const arr = byWeek.get(wk) ?? [];
    arr.push(r);
    byWeek.set(wk, arr);
  }
  const out: WeeklyReadiness[] = [];
  for (const [week, rows] of byWeek) {
    const n = rows.length;
    out.push({
      week,
      weekStart: startOfWeekIso(week),
      avgSleep: rows.reduce((s, r) => s + r.sleepHours, 0) / n,
      avgSoreness: rows.reduce((s, r) => s + r.soreness, 0) / n,
      avgMotivation: rows.reduce((s, r) => s + r.motivation, 0) / n,
      count: n,
    });
  }
  return out.sort((a, b) => (a.week < b.week ? 1 : -1));
}

// ---------- Session duration ----------

const MS_PER_HOUR = 3_600_000;

/** Total paused milliseconds through `throughMs` (includes an open pause starting at `workoutPausedAt`). */
export function workoutPausedDurationMs(session: SessionLog, throughMs: number): number {
  let ms = session.workoutPausedAccumMs ?? 0;
  if (session.workoutPausedAt) {
    const p = Date.parse(session.workoutPausedAt);
    if (!Number.isNaN(p)) ms += Math.max(0, throughMs - p);
  }
  return ms;
}

export function sessionDurationMs(session: SessionLog, sets: SetLog[]): number | null {
  if (!session.startedAt) return null;
  const start = Date.parse(session.startedAt);
  const end = session.completedAt
    ? Date.parse(session.completedAt)
    : Math.max(
        start,
        ...sets
          .filter((s) => s.sessionLogId === session.id && s.loggedAt)
          .map((s) => Date.parse(s.loggedAt!)),
      );
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  const raw = Math.max(0, end - start);
  if (session.completedAt) {
    const paused = workoutPausedDurationMs(session, end);
    return Math.max(0, raw - paused);
  }
  return raw;
}

/**
 * Session stopwatch elapsed time from `startedAt`, minus paused intervals.
 * Uses `nowMs` while the session is open.
 */
export function workoutWallClockElapsedMs(session: SessionLog, nowMs: number = Date.now()): number | null {
  if (!session.startedAt) return null;
  const start = Date.parse(session.startedAt);
  if (Number.isNaN(start)) return null;
  const end = session.completedAt ? Date.parse(session.completedAt) : nowMs;
  if (Number.isNaN(end)) return null;
  const wall = Math.max(0, end - start);
  const pausedThrough = session.completedAt ? end : nowMs;
  const paused = workoutPausedDurationMs(session, pausedThrough);
  return Math.max(0, wall - paused);
}

/** Fold an active pause into accum and clear `workoutPausedAt` (e.g. right before setting `completedAt`). */
export function finalizeWorkoutPauseAtCompletion(session: SessionLog, completedAtIso: string): SessionLog {
  const completedMs = Date.parse(completedAtIso);
  if (Number.isNaN(completedMs)) return session;
  let accum = session.workoutPausedAccumMs ?? 0;
  let pausedAt = session.workoutPausedAt;
  if (pausedAt) {
    const p = Date.parse(pausedAt);
    if (!Number.isNaN(p)) accum += Math.max(0, completedMs - p);
    pausedAt = undefined;
  }
  return { ...session, workoutPausedAccumMs: accum, workoutPausedAt: pausedAt };
}

/** Strength tonnage (lb) per clock hour when duration is known. */
export function strengthVolumeLbPerHour(
  strengthVolumeLb: number,
  durationMs: number | null,
): number | null {
  if (durationMs == null || durationMs <= 0) return null;
  if (strengthVolumeLb <= 0) return null;
  return strengthVolumeLb / (durationMs / MS_PER_HOUR);
}

/** Session strength volume ÷ wall-clock session length (`startedAt` → `completedAt`). */
export function sessionStrengthDensity(
  session: SessionLog,
  sets: SetLog[],
  lifts: Lift[],
  bodyweightLogs: BodyweightLog[] = [],
  readinessLogs: ReadinessLog[] = [],
): { strengthVolumeLb: number; durationMs: number | null; lbPerHour: number | null } {
  const highlights = sessionFinishHighlights(session, sets, lifts, bodyweightLogs, readinessLogs);
  const durationMs = sessionDurationMs(session, sets);
  return {
    strengthVolumeLb: highlights.strengthVolumeLb,
    durationMs,
    lbPerHour: strengthVolumeLbPerHour(highlights.strengthVolumeLb, durationMs),
  };
}

/** Default span for `rollingStrengthTrainingWindow` (calendar days, inclusive of `endDate`). */
export const DEFAULT_ROLLING_STRENGTH_WINDOW_DAYS = 28;

export type RollingStrengthTrainingWindow = {
  windowDays: number;
  startDate: string;
  endDate: string;
  /** Sessions with `completedAt` whose `date` falls in the window. */
  completedSessions: number;
  strengthVolumeLb: number;
  /** Sum of `sessionDurationMs` for completed sessions (only positive durations). */
  trainingDurationMs: number;
  /** How many completed sessions had a positive clock duration. */
  sessionsWithDuration: number;
  /** lb ÷ combined training hours; null if no duration or no volume. */
  lbPerTrainingHour: number | null;
  /** `strengthVolumeLb / windowDays` (tonnage spread across the calendar window). */
  strengthVolumeLbPerCalendarDay: number;
};

/**
 * Rolling window ending on `endDateIso` (YYYY-MM-DD): strength volume and density
 * over **completed** sessions only (`completedAt` set).
 */
export function rollingStrengthTrainingWindow(
  endDateIso: string,
  windowDays: number,
  sessions: SessionLog[],
  sets: SetLog[],
  lifts: Lift[],
  bodyweightLogs: BodyweightLog[] = [],
  readinessLogs: ReadinessLog[] = [],
): RollingStrengthTrainingWindow {
  const end = parseISO(endDateIso);
  const start = subDays(end, windowDays - 1);
  const startStr = format(start, 'yyyy-MM-dd');
  const endStr = endDateIso;

  let strengthVolumeLb = 0;
  let trainingDurationMs = 0;
  let sessionsWithDuration = 0;
  let completedSessions = 0;

  for (const s of sessions) {
    if (!s.completedAt) continue;
    if (s.date < startStr || s.date > endStr) continue;
    completedSessions++;
    const h = sessionFinishHighlights(s, sets, lifts, bodyweightLogs, readinessLogs);
    strengthVolumeLb += h.strengthVolumeLb;
    const dm = sessionDurationMs(s, sets);
    if (dm != null && dm > 0) {
      trainingDurationMs += dm;
      sessionsWithDuration++;
    }
  }

  const lbPerTrainingHour =
    trainingDurationMs > 0 ? strengthVolumeLbPerHour(strengthVolumeLb, trainingDurationMs) : null;

  return {
    windowDays,
    startDate: startStr,
    endDate: endStr,
    completedSessions,
    strengthVolumeLb,
    trainingDurationMs,
    sessionsWithDuration,
    lbPerTrainingHour,
    strengthVolumeLbPerCalendarDay: strengthVolumeLb / windowDays,
  };
}

export function fmtDurationShort(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
  return `${s}s`;
}

/** One completed instance of a template (e.g. U1→U1) for same-type progression. */
export type TemplateSessionProgressPoint = {
  sessionId: string;
  date: string;
  templateId: string;
  /** Sum of strength set tonnage (lb); excludes pure cardio/time. */
  strengthVolumeLb: number;
  completedSets: number;
  durationLabel: string | null;
  /** Tonnage change vs the previous completed session of this template only. */
  volumeDeltaLb: number | null;
  /** Percent change vs previous same-template session. */
  deltaPct: number | null;
};

/**
 * Chronological U1→U1, L1→L1, … series: strength volume and deltas only against
 * the prior session with the same `templateId`.
 */
export function buildTemplateSessionProgressSeries(
  templateId: TemplateId,
  sessions: SessionLog[],
  sets: SetLog[],
  lifts: Lift[],
  bodyweightLogs: BodyweightLog[],
  readinessLogs: ReadinessLog[],
): TemplateSessionProgressPoint[] {
  const liftMap = new Map(lifts.map((l) => [l.id, l]));
  const rxBySession = readinessBySessionId(readinessLogs);
  const filtered = sessions
    .filter((s) => s.templateId === templateId && s.completedAt)
    .sort((a, b) => a.date.localeCompare(b.date));
  const out: TemplateSessionProgressPoint[] = [];
  let prevVol: number | null = null;
  for (const s of filtered) {
    const sessionSets = sets.filter((x) => x.sessionLogId === s.id && x.status === 'completed');
    const bw = bodyweightLbForSessionVolume(s, rxBySession.get(s.id), bodyweightLogs);
    let strengthVolumeLb = 0;
    for (const x of sessionSets) {
      const lift = liftMap.get(x.liftId);
      strengthVolumeLb += strengthVolumeLbForSet(x, lift, bw);
    }
    const durationMs = sessionDurationMs(s, sets);
    const durationLabel =
      durationMs != null && durationMs > 0 ? fmtDurationShort(durationMs) : null;
    const volumeDeltaLb = prevVol != null ? strengthVolumeLb - prevVol : null;
    const deltaPct =
      prevVol != null && prevVol > 0 ? ((strengthVolumeLb - prevVol) / prevVol) * 100 : null;
    out.push({
      sessionId: s.id,
      date: s.date,
      templateId,
      strengthVolumeLb,
      completedSets: sessionSets.length,
      durationLabel,
      volumeDeltaLb,
      deltaPct,
    });
    prevVol = strengthVolumeLb;
  }
  return out;
}

/**
 * Most recent completed working-set weight for a lift across
 * all provided set_logs. Returns null if no qualifying sets exist.
 * Excludes warmup and max_test intent.
 */
export function mostRecentWorkingWeight(
  liftId: string,
  sets: SetLog[],
  sessions: SessionLog[],
): number | null {
  const sessionDate = new Map(sessions.map((s) => [s.id, s.date]));
  const qualifying = sets
    .filter((s) => {
      const intent = s.intent ?? 'working';
      const performedLift = s.liftId === liftId || s.substituteLiftId === liftId;
      return (
        performedLift &&
        s.status === 'completed' &&
        (intent === 'working' || intent === 'backoff') &&
        (s.weight ?? 0) > 0 &&
        sessionDate.has(s.sessionLogId)
      );
    })
    .sort((a, b) => {
      const da = sessionDate.get(a.sessionLogId) ?? '';
      const db = sessionDate.get(b.sessionLogId) ?? '';
      if (da !== db) return da < db ? 1 : -1;
      return (b.weight ?? 0) - (a.weight ?? 0);
    });
  return qualifying[0]?.weight ?? null;
}

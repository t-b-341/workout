import { sortSetsChronologically } from './stats';
import type { Lift, SessionLog, SetLog } from './types';

/** The session holding hand-entered lifetime bests. Its date is the day they were added, not lifted. */
export const OPENING_PR_SESSION_ID = 'session-opening-pr-baseline';

export type BestFilter = {
  liftId: string | null;
  /** Exact rep count. */
  reps: number | null;
  /** `yyyy` or `yyyy-MM`. */
  period: string | null;
};

export type RankableSet = {
  setId: string;
  liftId: string;
  liftName: string;
  reps: number;
  /** Added load, 0 for bodyweight only. For `p1_assisted`, the assistance. */
  weight: number;
  date: string;
  openingPr: boolean;
};

export type LiftBests = { liftId: string; liftName: string; bests: RankableSet[] };

/** Completed, non-warm-up sets that can be a best, oldest first. */
export function rankableSets(sets: SetLog[], sessions: SessionLog[], lifts: Lift[]): RankableSet[] {
  const liftById = new Map(lifts.map((l) => [l.id, l]));
  const sessionDate = new Map(sessions.map((s) => [s.id, s.date]));
  const out: RankableSet[] = [];
  for (const s of sortSetsChronologically(sets, sessions)) {
    const lift = liftById.get(s.liftId);
    const date = sessionDate.get(s.sessionLogId);
    if (!lift || !date || lift.repUnit !== 'reps') continue;
    if (s.status !== 'completed' || s.intent === 'warmup' || s.reps <= 0) continue;
    // No load only makes sense for bodyweight work; a 0 lb barbell set is a blank.
    if (s.weight <= 0 && lift.equipment !== 'bodyweight') continue;
    out.push({
      setId: s.id,
      liftId: lift.id,
      liftName: lift.name,
      reps: s.reps,
      weight: s.weight,
      date,
      openingPr: s.sessionLogId === OPENING_PR_SESSION_ID,
    });
  }
  return out;
}

function beats(a: RankableSet, b: RankableSet): boolean {
  return a.liftId === 'p1_assisted' ? a.weight < b.weight : a.weight > b.weight;
}

/** Best set per exercise and rep count, exercises by name, reps low to high. Ties keep the first. */
export function bestSets(ranked: RankableSet[], { liftId, reps, period }: BestFilter): LiftBests[] {
  const byLift = new Map<string, Map<number, RankableSet>>();
  for (const s of ranked) {
    if (liftId !== null && s.liftId !== liftId) continue;
    if (reps !== null && s.reps !== reps) continue;
    if (period !== null && (s.openingPr || !s.date.startsWith(period))) continue;
    const byReps = byLift.get(s.liftId) ?? new Map<number, RankableSet>();
    byLift.set(s.liftId, byReps);
    const best = byReps.get(s.reps);
    if (!best || beats(s, best)) byReps.set(s.reps, s);
  }
  return [...byLift.entries()]
    .map(([id, byReps]) => {
      const all = [...byReps.values()].sort((a, b) => a.reps - b.reps);
      // With no load, more reps is the record, so only the longest bodyweight set counts.
      const unloaded = id === 'p1_assisted' ? [] : all.filter((b) => b.weight === 0);
      const longest = unloaded[unloaded.length - 1];
      const bests = all.filter((b) => !unloaded.includes(b) || b === longest);
      return { liftId: id, liftName: all[0]?.liftName ?? id, bests };
    })
    .sort((a, b) => a.liftName.localeCompare(b.liftName));
}

/** What the filters offer: only values that were logged. Newest time first. */
export function bestFilterOptions(ranked: RankableSet[]) {
  const dated = ranked.filter((s) => !s.openingPr);
  const newestFirst = (values: string[]) => [...new Set(values)].sort().reverse();
  return {
    lifts: [...new Map(ranked.map((s) => [s.liftId, s.liftName]))]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    reps: [...new Set(ranked.map((s) => s.reps))].sort((a, b) => a - b),
    years: newestFirst(dated.map((s) => s.date.slice(0, 4))),
    months: newestFirst(dated.map((s) => s.date.slice(0, 7))),
  };
}

/** Address parameters for the filters. */
export const BEST_PARAMS = { liftId: 'lift', reps: 'reps', period: 'when' } as const;

export function parseBestFilter(params: Pick<URLSearchParams, 'get'>): BestFilter {
  const reps = params.get(BEST_PARAMS.reps) ?? '';
  const period = params.get(BEST_PARAMS.period) ?? '';
  return {
    liftId: params.get(BEST_PARAMS.liftId) || null,
    reps: /^[1-9]\d*$/.test(reps) ? Number(reps) : null,
    period: /^\d{4}(-\d{2})?$/.test(period) ? period : null,
  };
}

import { LIFTS, QUICK_DEFAULT_LIFT_IDS } from './seed';
import { mostRecentWorkingWeight } from './stats';
import { localDelete, localUpsert } from './sync';
import type {
  Complex,
  Prescription,
  QuickLoadout,
  QuickSessionTier,
  RepUnit,
  SessionLog,
  SetLog,
} from './types';

export const QUICK_MIN_LIFTS = 1;
export const QUICK_MAX_LIFTS = 8;
export const QUICK_MAX_SETS = 20;

/** Names shown in the app. `coffee` stays the stored value so past sessions and saved loadouts keep working. */
export const TIER_NAMES: Record<QuickSessionTier, string> = {
  coffee: 'Quick/Custom',
  top_set: 'Top Set',
  full: 'Full',
};

export type SetScheme = { weight: number; sets: number; reps: number };

/** Parse weight x sets x reps, e.g. "315x8x2" = 8 sets of 2 at 315. Null when it isn't one. */
export function parseSetScheme(text: string): SetScheme | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+)\s*[x×*]\s*(\d+)\s*$/i.exec(text);
  if (!m) return null;
  const [weight, sets, reps] = m.slice(1).map(Number);
  if (weight > 2000 || sets < 1 || sets > QUICK_MAX_SETS || reps < 1 || reps > 100) return null;
  return { weight, sets, reps };
}

// Retained for backwards compatibility; `full` tier defaults mirror these.
const QUICK_SETS = 1;
const QUICK_REP_MIN = 1;
const QUICK_REP_MAX = 2;

/** Per-tier set/rep defaults for synthetic quick prescriptions. */
export const TIER_DEFAULTS: Record<QuickSessionTier, { sets: number; repMin: number; repMax: number }> = {
  coffee:  { sets: 1, repMin: 1, repMax: 2 },
  top_set: { sets: 2, repMin: 1, repMax: 3 },
  full:    { sets: QUICK_SETS, repMin: QUICK_REP_MIN, repMax: QUICK_REP_MAX },
};

/** Starting duration for exercises counted in seconds or minutes, where 1-2 "reps" makes no sense. */
const TIMED_DEFAULTS: Partial<Record<RepUnit, number>> = { seconds: 30, minutes: 20 };

export const OLYMPIC_LIFT_IDS = new Set<string>([
  'sn','cj','cl','jk','power_snatch','muscle_snatch','hang_snatch','drop_snatch',
  'snatch_balance','oh_squat','power_clean','muscle_clean','hang_clean',
  'push_jerk','split_jerk','btn_jerk',
]);

/**
 * Build synthetic Prescription objects for a quick session.
 * Weight comes from mostRecentWorkingWeight(); falls back to
 * prescriptionFallback map (current prescription weights).
 * These are never stored in the DB — runtime only.
 */
export function buildQuickPrescriptions(
  liftIds: string[],
  allSets: SetLog[],
  allSessions: SessionLog[],
  prescriptionFallback: Map<string, number>,
  tier: QuickSessionTier = 'full',
): Prescription[] {
  const defaults = TIER_DEFAULTS[tier];
  const seen = new Map<string, number>();
  return liftIds.map((liftId, i) => {
    const nth = (seen.get(liftId) ?? 0) + 1;
    seen.set(liftId, nth);
    const recent = mostRecentWorkingWeight(liftId, allSets, allSessions);
    const weight = recent ?? prescriptionFallback.get(liftId) ?? 0;
    const olympic = OLYMPIC_LIFT_IDS.has(liftId);
    const repUnit = LIFTS.find((l) => l.id === liftId)?.repUnit ?? 'reps';
    const timed = TIMED_DEFAULTS[repUnit];
    const repMin = timed ?? (olympic ? 1 : defaults.repMin);
    const repMax = timed ?? (olympic ? 3 : defaults.repMax);
    return {
      // Logged sets are matched by this id, so a repeated lift needs its own.
      id: nth === 1 ? `quick-${liftId}` : `quick-${liftId}-${nth}`,
      templateId: 'QUICK',
      liftId,
      order: i,
      weight,
      sets: defaults.sets,
      repMin,
      repMax,
      notes: timed
        ? 'Quick session'
        : olympic
          ? 'Quick session — singles to triples'
          : 'Quick session — singles or doubles',
    };
  });
}

export function buildComplexPrescriptions(
  complex: Complex,
  sharedWeight: number,
): Prescription[] {
  return complex.elements.map((el, i) => ({
    id: `quick-complex-${complex.id}-${i}`,
    templateId: 'QUICK' as const,
    liftId: el.liftId,
    order: i,
    weight: sharedWeight,
    sets: 1,
    repMin: el.reps,
    repMax: el.reps,
    complexId: complex.id,
    notes: `Complex: ${complex.label} (step ${i + 1})`,
  }));
}

export type QuickPreset = {
  label: string;
  tier: QuickSessionTier;
  liftIds: string[];
};

export const QUICK_PRESETS: QuickPreset[] = [
  // Quick/Custom presets — single movement, fast setup
  { label: 'OHP', tier: 'coffee', liftIds: ['ohp'] },
  { label: 'Bench', tier: 'coffee', liftIds: ['bp'] },
  { label: 'Push Press', tier: 'coffee', liftIds: ['pp'] },
  { label: 'Squat', tier: 'coffee', liftIds: ['back_squat'] },
  { label: 'Deadlift', tier: 'coffee', liftIds: ['dl'] },
  { label: 'Row', tier: 'coffee', liftIds: ['bbr'] },
  { label: 'Pull-ups', tier: 'coffee', liftIds: ['p1_bw'] },
  // Top Set presets — 2-3 movements
  { label: 'Upper — Press + Row', tier: 'top_set', liftIds: ['bp', 'bbr'] },
  { label: 'Upper — OHP + Row', tier: 'top_set', liftIds: ['ohp', 'bbr'] },
  { label: 'Upper — PP + Row', tier: 'top_set', liftIds: ['pp', 'bbr'] },
  { label: 'Lower — Squat + DL', tier: 'top_set', liftIds: ['back_squat', 'dl'] },
  { label: 'Lower — Squat only', tier: 'top_set', liftIds: ['back_squat'] },
  { label: 'Lower — DL only', tier: 'top_set', liftIds: ['dl'] },
  // Full presets
  { label: 'Upper — Full Press Day', tier: 'full', liftIds: ['bp', 'ohp', 'bbr'] },
  { label: 'Lower — Full Lower Day', tier: 'full', liftIds: ['back_squat', 'dl', 'rdl'] },
  { label: 'Default', tier: 'full', liftIds: [...QUICK_DEFAULT_LIFT_IDS] },
  // Weightlifting presets
  { label: 'Weightlifting — SN, CJ, Front Squat', tier: 'top_set', liftIds: ['sn', 'cj', 'front_squat'] },
  { label: 'Classic Lift — SN, CJ', tier: 'top_set', liftIds: ['sn', 'cj'] },
  { label: 'Snatch only', tier: 'coffee', liftIds: ['sn'] },
  { label: 'Clean and Jerk only', tier: 'coffee', liftIds: ['cj'] },
  // Technique / position work (light)
  { label: 'Snatch Technique — OHSQ, Muscle SN, Drop SN', tier: 'coffee', liftIds: ['oh_squat', 'muscle_snatch', 'drop_snatch'] },
  { label: 'Clean Technique — Front Squat, Muscle CL, Hang CL', tier: 'coffee', liftIds: ['front_squat', 'muscle_clean', 'hang_clean'] },
  // Predefined complexes (each movement logged as a separate slot)
  { label: 'Clean Complex — Clean + Front Squat + Jerk', tier: 'top_set', liftIds: ['cl', 'front_squat', 'jk'] },
  { label: 'Snatch Complex — Power SN + OHSQ + Snatch', tier: 'top_set', liftIds: ['power_snatch', 'oh_squat', 'sn'] },
];

export async function saveQuickLoadout(
  loadout: Omit<QuickLoadout, 'updatedAt'>,
): Promise<void> {
  await localUpsert('quick_loadouts', {
    ...loadout,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteQuickLoadout(id: string): Promise<void> {
  await localDelete('quick_loadouts', id, { undoLabel: 'Loadout' });
}

export function newLoadoutId(): string {
  return `ql-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export { QUICK_DEFAULT_LIFT_IDS };

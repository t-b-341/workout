import { LIFTS } from './seed';
import type { Lift, MovementPattern, MuscleGroup } from './types';

/** Headings in the Quick/Custom exercise picker, in display order. */
export const FAMILY_ORDER = [
  'Chest',
  'Overhead press',
  'Rows & upper back',
  'Pull-ups',
  'Arms',
  'Squat',
  'Hinge',
  'Snatch',
  'Clean',
  'Jerk',
  'Olympic',
  'Core & carry',
  'Cardio',
  'Other',
] as const;

export type MovementFamily = (typeof FAMILY_ORDER)[number];

const FAMILY_BY_PATTERN: Record<MovementPattern, MovementFamily> = {
  'horiz-push': 'Chest',
  'vert-push': 'Overhead press',
  'horiz-pull': 'Rows & upper back',
  'vert-pull': 'Pull-ups',
  squat: 'Squat',
  hinge: 'Hinge',
  olympic: 'Olympic',
  carry: 'Core & carry',
  core: 'Core & carry',
  cardio: 'Cardio',
};

/** Only for exercises whose `pattern` is missing or too broad to find them by. */
const FAMILY_BY_LIFT_ID: Record<string, MovementFamily> = {
  ubr: 'Rows & upper back',
  zercher_squat: 'Squat',
  bonk_carry: 'Core & carry',
  sn: 'Snatch',
  snatch_pull: 'Snatch',
  power_snatch: 'Snatch',
  hang_snatch: 'Snatch',
  muscle_snatch: 'Snatch',
  drop_snatch: 'Snatch',
  snatch_balance: 'Snatch',
  oh_squat: 'Snatch',
  cl: 'Clean',
  cj: 'Clean',
  clean_pull: 'Clean',
  power_clean: 'Clean',
  hang_clean: 'Clean',
  muscle_clean: 'Clean',
  jk: 'Jerk',
  push_jerk: 'Jerk',
  split_jerk: 'Jerk',
  btn_jerk: 'Jerk',
};

const ARM_MUSCLES: ReadonlySet<MuscleGroup> = new Set<MuscleGroup>(['biceps', 'triceps', 'forearms']);

/** Never throws an exercise away: one that fits nowhere is 'Other'. */
export function movementFamily(lift: Lift): MovementFamily {
  const byId = FAMILY_BY_LIFT_ID[lift.id];
  if (byId) return byId;
  const muscles = lift.muscleGroups ?? [];
  if (muscles.length > 0 && muscles.every((m) => ARM_MUSCLES.has(m))) return 'Arms';
  return (lift.pattern && FAMILY_BY_PATTERN[lift.pattern]) ?? 'Other';
}

export type LiftGroup = { family: MovementFamily; lifts: Lift[] };

const CATALOG_INDEX = new Map(LIFTS.map((l, i) => [l.id, i]));

/** Every lift once, under its family. `first` moves one family to the top; empty families are left out. */
export function groupLiftsByFamily(lifts: Lift[], first?: MovementFamily): LiftGroup[] {
  const rank = (l: Lift) => CATALOG_INDEX.get(l.id) ?? LIFTS.length;
  const sorted = [...lifts].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const order = first ? [first, ...FAMILY_ORDER.filter((f) => f !== first)] : FAMILY_ORDER;
  return order
    .map((family) => ({ family, lifts: sorted.filter((l) => movementFamily(l) === family) }))
    .filter((g) => g.lifts.length > 0);
}

'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { kcalFromMacros } from './macros';
import { groupFields, loadSettingGroup, putSettingItems } from './settings';
import { SETTING_KEYS } from './settingsCarry';

/** US fluid ounces → milliliters (nutrition labels / gallon water). */
export const ML_PER_US_FLOZ = 29.5735295625;

/** Default daily hydration target: 128 fl oz (1 US gallon). */
export const DEFAULT_HYDRATION_TARGET_ML = Math.round(128 * ML_PER_US_FLOZ);

export function mlToUsFloz(ml: number): number {
  return ml / ML_PER_US_FLOZ;
}

export function usFlozToMl(oz: number): number {
  return Math.round(oz * ML_PER_US_FLOZ);
}

export type RecoveryPrefs = {
  hydrationTargetMl: number;
  /** Single “bottle” increment for quick refills (fl oz). */
  bottleRefillOz: number;
  nutritionTargets: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
};

/** Default macro targets; carbs rounded from remaining kcal after protein & fat. */
const DEFAULT_PROTEIN_G = 185;
const DEFAULT_FAT_G = 75;
const DEFAULT_CARBS_G = 374;
const DEFAULT_CALORIES = kcalFromMacros(DEFAULT_PROTEIN_G, DEFAULT_CARBS_G, DEFAULT_FAT_G);

export const DEFAULT_RECOVERY_PREFS: RecoveryPrefs = {
  hydrationTargetMl: DEFAULT_HYDRATION_TARGET_ML,
  bottleRefillOz: 16,
  nutritionTargets: {
    calories: DEFAULT_CALORIES,
    proteinG: DEFAULT_PROTEIN_G,
    carbsG: DEFAULT_CARBS_G,
    fatG: DEFAULT_FAT_G,
  },
};

/** US fl oz; largest “bottle” quick-refill option (128 = 1 gal). */
export const BOTTLE_REFILL_OZ_MAX = 128;

/** Normalize the stored setting (or a missing one) into prefs. Exported for tests. */
export function normalizeRecoveryPrefsValue(v: unknown): RecoveryPrefs {
  const partial = v as Partial<RecoveryPrefs> | undefined;
  if (!partial || typeof partial !== 'object') return { ...DEFAULT_RECOVERY_PREFS };
  const bo = partial.bottleRefillOz ?? DEFAULT_RECOVERY_PREFS.bottleRefillOz;
  return {
    hydrationTargetMl: partial.hydrationTargetMl ?? DEFAULT_RECOVERY_PREFS.hydrationTargetMl,
    bottleRefillOz: Math.min(BOTTLE_REFILL_OZ_MAX, Math.max(8, bo)),
    nutritionTargets: {
      calories: partial.nutritionTargets?.calories ?? DEFAULT_RECOVERY_PREFS.nutritionTargets.calories,
      proteinG: partial.nutritionTargets?.proteinG ?? DEFAULT_RECOVERY_PREFS.nutritionTargets.proteinG,
      carbsG: partial.nutritionTargets?.carbsG ?? DEFAULT_RECOVERY_PREFS.nutritionTargets.carbsG,
      fatG: partial.nutritionTargets?.fatG ?? DEFAULT_RECOVERY_PREFS.nutritionTargets.fatG,
    },
  };
}

export async function loadRecoveryPrefs(): Promise<RecoveryPrefs> {
  return normalizeRecoveryPrefsValue(groupFields(await loadSettingGroup(SETTING_KEYS.recoveryPrefs)));
}

/** Writes only the fields in `patch`, so a change to another field on another device survives. */
export async function patchRecoveryPrefs(patch: Partial<RecoveryPrefs>) {
  const fields: Partial<RecoveryPrefs> = { ...patch };
  if (patch.nutritionTargets) {
    const cur = await loadRecoveryPrefs();
    fields.nutritionTargets = { ...cur.nutritionTargets, ...patch.nutritionTargets };
  }
  await putSettingItems(SETTING_KEYS.recoveryPrefs, fields);
}

export function useRecoveryPrefs(): RecoveryPrefs {
  return useLiveQuery(loadRecoveryPrefs, []) ?? normalizeRecoveryPrefsValue(undefined);
}

import type { UserSetting } from './types';

/**
 * Before Dexie v42 these settings lived in `meta` on each device. The upgrade
 * copies them to `user_settings` as read-only "carried" rows, `<key>@phone` or
 * `<key>@pc`, and every later change is written to `<key>` (or `<key>:<item>`).
 *
 * Reads take the edited row, then the phone's carried value, then the PC's. So
 * the phone beats the PC whichever syncs first, no device overwrites another's
 * old settings, and an edit made after the upgrade beats both.
 *
 * No imports with side effects: `db.ts` runs this inside a version upgrade.
 */
export type DeviceKind = 'phone' | 'pc';

export const SETTING_KEYS = {
  hidePrescribed: 'today:hidePrescribed:v1',
  autoRaise: 'progression:autoRaise:v1',
  disabledTemplates: 'today:disabledTemplates:v1',
  disabledMeasureFields: 'measure:disabledFields:v1',
  disabledQuickTiers: 'quick:disabledTiers:v1',
  hiddenCheckinItems: 'checkin:hiddenItems:v1',
  hiddenHistoryTabs: 'history:hiddenTabs:v1',
  customBjjTechniques: 'martial:customBjj:v1',
  customWrestlingTechniques: 'martial:customWrestling:v1',
  favoriteLifts: 'favorite-lifts:v1',
  mesocycle: 'mesocycle:config',
  recoveryPrefs: 'recovery:prefs',
  wellnessTargets: 'wellness:targets:v1',
  programTargets: 'export:programTargets:v2',
} as const;

/** One setting per calendar day: `<prefix><date>`. */
export const WORKDAY_SETTING_PREFIX = 'workout:workday:v1:' as const;

const SYNCED_KEYS: ReadonlySet<string> = new Set(Object.values(SETTING_KEYS));

export function isSyncedSettingKey(key: string): boolean {
  return SYNCED_KEYS.has(key) || key.startsWith(WORKDAY_SETTING_PREFIX);
}

export function carriedSettingId(key: string, device: DeviceKind): string {
  return `${key}@${device}`;
}

export function isCarriedSettingId(id: string): boolean {
  return /@(phone|pc)$/.test(id);
}

export function carriedSettingsFromMeta(
  rows: { key: string; value: unknown }[],
  device: DeviceKind,
  nowIso: string,
): UserSetting[] {
  return rows
    .filter((row) => isSyncedSettingKey(row.key) && row.value != null)
    .map((row) => ({ id: carriedSettingId(row.key, device), value: row.value, editedAt: nowIso }));
}

export type DeviceSignals = {
  userAgent: string;
  maxTouchPoints: number;
  /** Shorter side of the screen in CSS pixels. */
  screenShortSide: number;
};

/** The device itself, not the Wide/Phone layout choice. Tablets count as `pc`. */
export function deviceKindFrom(s: DeviceSignals): DeviceKind {
  if (/iPhone|iPod|Android.*Mobile/i.test(s.userAgent)) return 'phone';
  // A phone browser asking for the desktop site sends a computer's user agent.
  return s.maxTouchPoints > 0 && s.screenShortSide > 0 && s.screenShortSide < 600 ? 'phone' : 'pc';
}

export function currentDeviceKind(): DeviceKind {
  if (typeof navigator === 'undefined') return 'pc';
  return deviceKindFrom({
    userAgent: navigator.userAgent ?? '',
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    screenShortSide: typeof screen === 'undefined' ? 0 : Math.min(screen.width, screen.height),
  });
}

/** When both this device and the server changed a setting, the later edit wins. */
export function serverSettingWins(
  local: Pick<UserSetting, 'id' | 'editedAt'>,
  server: Pick<UserSetting, 'editedAt'>,
): boolean {
  // Carried rows are never edited; the first one uploaded for a device kind stays.
  if (isCarriedSettingId(local.id)) return true;
  return Date.parse(server.editedAt) > Date.parse(local.editedAt);
}

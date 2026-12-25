/**
 * Pure logic for Bonk Check-in (task 017): which day an entry is about, and its row.
 * No I/O, no UI.
 */
import { format, subDays } from 'date-fns';
import type { Scale5 } from '@/lib/checkinFlow';
import { toRemote } from '@/lib/syncCodec';
import { addDaysIso } from '@/lib/time';
import type { BonkCheckin, BonkDrink } from '@/lib/types';

/** An evening runs until 5am the next calendar day. */
export const BONK_DAY_START_HOUR = 5;

/** "What helped?" is asked from this desire up. */
export const BONK_HELPED_MIN_DESIRE = 3;

/** Offered on the sheet. Stored as free text; these lists are UI only. */
export const BONK_HELPED = ['waited it out', 'food', 'exercise', 'talked to someone', 'left'] as const;
export const BONK_CONTEXT = ['stress', 'social', 'bored', 'habit', 'celebrating', 'tired'] as const;

const day = (d: Date) => format(d, 'yyyy-MM-dd');

/** The two days an entry logged at `loggedAt` can be about. */
export function bonkDayOptions(loggedAt: Date): { today: string; lastNight: string } {
  return { today: day(loggedAt), lastNight: day(subDays(loggedAt, 1)) };
}

export function defaultBonkDate(loggedAt: Date): string {
  const { today, lastNight } = bonkDayOptions(loggedAt);
  return loggedAt.getHours() < BONK_DAY_START_HOUR ? lastNight : today;
}

/** `HH:mm` for a time input; empty when absent. */
export function timeInputValue(iso: string | undefined): string {
  return iso ? format(new Date(iso), 'HH:mm') : '';
}

/** A time on the evening of `date`; before 5am belongs to the next calendar day. */
export function eveningTimeToIso(date: string, time: string): string {
  const calendarDay = Number(time.slice(0, 2)) < BONK_DAY_START_HOUR ? addDaysIso(date, 1) : date;
  return new Date(`${calendarDay}T${time}:00`).toISOString();
}

/** Drinks tapped for `date` that no check-in covers yet, oldest first. */
export function drinksSinceLastCheckin(
  drinks: readonly BonkDrink[],
  checkins: readonly Pick<BonkCheckin, 'loggedAt'>[],
  date: string,
): BonkDrink[] {
  const lastCheckin = Math.max(0, ...checkins.map((c) => Date.parse(c.loggedAt)));
  return drinks
    .filter((d) => d.date === date && Date.parse(d.loggedAt) > lastCheckin)
    .sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt));
}

export function asksWhatHelped(desire: number, drank: boolean | null): boolean {
  return drank === false && desire >= BONK_HELPED_MIN_DESIRE;
}

/** Answers that don't apply (drinks on a No, what helped on a Yes) are dropped. */
export function buildBonkRow({
  id,
  loggedAt,
  date,
  desire,
  drank,
  drinks,
  lastDrinkTime,
  helped = [],
  context = [],
  note,
}: {
  id: string;
  loggedAt: string;
  date: string;
  desire: Scale5;
  drank: boolean;
  drinks?: number;
  /** `HH:mm`, local. */
  lastDrinkTime?: string;
  helped?: readonly string[];
  context?: readonly string[];
  note?: string;
}): BonkCheckin {
  const text = note?.trim();
  return {
    id,
    date,
    loggedAt,
    desire,
    drank,
    ...(drank && drinks ? { drinks } : {}),
    ...(drank && lastDrinkTime ? { lastDrinkAt: eveningTimeToIso(date, lastDrinkTime) } : {}),
    ...(asksWhatHelped(desire, drank) && helped.length > 0 ? { helped: [...helped] } : {}),
    ...(context.length > 0 ? { context: [...context] } : {}),
    ...(text ? { note: text } : {}),
  };
}

/** Upserts skip missing fields, so cleared answers must go up as null or the server keeps the old ones. */
export function bonkPushPayload(row: Omit<BonkCheckin, 'updatedAt'>): Record<string, unknown> {
  return {
    ...toRemote({ drinks: null, lastDrinkAt: null, helped: null, context: null, note: null }),
    ...toRemote(row),
  };
}

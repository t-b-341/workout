import type { MartialArt, MartialArtsLog } from './types';

export const MARTIAL_ARTS: readonly { id: MartialArt; label: string }[] = [
  { id: 'wrestling', label: 'Wrestling' },
  { id: 'judo', label: 'Judo' },
  { id: 'bjj', label: 'BJJ' },
  { id: 'mma', label: 'MMA' },
  { id: 'muay_thai', label: 'Muay Thai' },
  { id: 'boxing', label: 'Boxing' },
  { id: 'striking', label: 'Striking' },
];

export const DEFAULT_CLASS_MIN = 60;

export type ClassEntry = { durationMin: number; notes: string };

export function martialArtLabel(id: MartialArt): string {
  return MARTIAL_ARTS.find((m) => m.id === id)?.label ?? id;
}

/** One row per picked class, in the order the picker shows them. */
export function buildClassRows(
  date: string,
  picked: Partial<Record<MartialArt, ClassEntry>>,
  loggedAt: string,
  newId: () => string,
): MartialArtsLog[] {
  return MARTIAL_ARTS.flatMap(({ id }) => {
    const entry = picked[id];
    if (!entry) return [];
    const notes = entry.notes.trim();
    return [{ id: newId(), date, discipline: id, durationMin: entry.durationMin, ...(notes ? { notes } : {}), loggedAt }];
  });
}

export function sortClassesNewestFirst(rows: readonly MartialArtsLog[]): MartialArtsLog[] {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt));
}

/** Classes from `weekStart` on, the ones before it, and a line such as "2 classes · 150 min". */
export function classWeek(rows: readonly MartialArtsLog[], weekStart: string) {
  const thisWeek = rows.filter((r) => r.date >= weekStart);
  const minutes = thisWeek.reduce((sum, r) => sum + r.durationMin, 0);
  return {
    thisWeek,
    earlier: rows.filter((r) => r.date < weekStart),
    summary: `${thisWeek.length} ${thisWeek.length === 1 ? 'class' : 'classes'} · ${minutes} min`,
  };
}

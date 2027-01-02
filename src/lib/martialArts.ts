import { toRemote } from './syncCodec';
import type { GiStyle, MartialArt, MartialArtsLog, WorkedOn } from './types';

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

export const GI_STYLES: readonly { id: GiStyle; label: string }[] = [
  { id: 'gi', label: 'Gi' },
  { id: 'nogi', label: 'No-Gi' },
];

const TECHNIQUE_TYPES = ['Takedowns', 'Submissions', 'Sweeps', 'Passes', 'Transitions', 'Escapes'] as const;
type TechniqueType = (typeof TECHNIQUE_TYPES)[number];
const GUARD: readonly TechniqueType[] = ['Submissions', 'Sweeps', 'Passes', 'Transitions'];
const PINNED: readonly TechniqueType[] = ['Submissions', 'Transitions', 'Escapes'];

/** BJJ positions and the technique types that fit each. */
const BJJ_POSITIONS: readonly { name: string; types: readonly TechniqueType[] }[] = [
  { name: 'Standing', types: ['Takedowns', 'Submissions', 'Transitions'] },
  { name: 'Closed guard', types: GUARD },
  { name: 'Open guard', types: GUARD },
  { name: 'Half guard', types: GUARD },
  { name: 'Side control', types: PINNED },
  { name: 'Knee on belly', types: PINNED },
  { name: 'North-south', types: PINNED },
  { name: 'Mount', types: PINNED },
  { name: 'Back control', types: PINNED },
  { name: 'Turtle', types: PINNED },
  { name: 'Leg entanglement', types: ['Submissions', 'Sweeps', 'Transitions', 'Escapes'] },
];

/** Classes that record what was worked on. */
export type DetailedArt = 'bjj' | 'wrestling';

/** The buttons for a class, in groups. */
export const TECHNIQUE_GROUPS: Record<DetailedArt, readonly { title: string; names: readonly string[] }[]> = {
  bjj: [{ title: 'Positions', names: BJJ_POSITIONS.map((p) => p.name) }],
  wrestling: [
    {
      title: 'Takedowns',
      names: [
        'Single leg',
        'Double leg',
        'High crotch',
        'Arm drag',
        'Snap down',
        'Ankle pick',
        'Duck under',
        "Fireman's carry",
        'Body lock',
      ],
    },
    { title: 'Ties and setups', names: ['Stance and motion', 'Hand fighting', 'Collar tie', 'Underhook'] },
    { title: 'Defense', names: ['Sprawl', 'Whizzer'] },
    { title: 'Mat', names: ['Breakdowns', 'Riding', 'Stand-ups', 'Pins'] },
  ],
};

export function isDetailedArt(id: MartialArt): id is DetailedArt {
  return id === 'bjj' || id === 'wrestling';
}

export function builtInTechniques(art: DetailedArt): string[] {
  return TECHNIQUE_GROUPS[art].flatMap((g) => g.names);
}

/** An added position could be anything, so it offers every type. */
export function techniqueTypesFor(position: string): readonly string[] {
  return BJJ_POSITIONS.find((p) => p.name === position)?.types ?? TECHNIQUE_TYPES;
}

/** Picks or unpicks one, keeping the order of the buttons with added ones last. */
export function toggleTechnique(art: DetailedArt, list: readonly WorkedOn[], name: string): WorkedOn[] {
  if (list.some((t) => t.name === name)) return list.filter((t) => t.name !== name);
  const names = builtInTechniques(art);
  const rank = (t: WorkedOn) => (names.includes(t.name) ? names.indexOf(t.name) : names.length);
  return [...list, { name, types: [] }].sort((a, b) => rank(a) - rank(b));
}

export function toggleTechniqueType(list: readonly WorkedOn[], name: string, type: string): WorkedOn[] {
  return list.map((t) => {
    if (t.name !== name) return t;
    const on = t.types.includes(type);
    return { name, types: TECHNIQUE_TYPES.filter((x) => (x === type ? !on : t.types.includes(x))) };
  });
}

/** A typed name without stray spaces, or the matching one in `existing`. Empty when nothing was typed. */
export function cleanTechniqueName(raw: string, existing: readonly string[]): string {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, 40).trim();
  return existing.find((x) => x.toLowerCase() === name.toLowerCase()) ?? name;
}

export type ClassDetails = { giStyle?: GiStyle; workedOn?: WorkedOn[] };
export type ClassEntry = ClassDetails & { durationMin: number; notes: string };

/** Only the details that class records, leaving out empty ones. */
export function detailsFor(art: MartialArt, { giStyle, workedOn }: ClassDetails): ClassDetails {
  return {
    ...(art === 'bjj' && giStyle ? { giStyle } : {}),
    ...(isDetailedArt(art) && workedOn && workedOn.length > 0 ? { workedOn } : {}),
  };
}

export function martialArtLabel(id: MartialArt): string {
  return MARTIAL_ARTS.find((m) => m.id === id)?.label ?? id;
}

/** "BJJ (No-Gi)", or just the class. */
export function classTitle(row: Pick<MartialArtsLog, 'discipline' | 'giStyle'>): string {
  const style = GI_STYLES.find((g) => g.id === row.giStyle)?.label;
  return martialArtLabel(row.discipline) + (style ? ` (${style})` : '');
}

/** "Half guard: Sweeps · Mount", or "Single leg, Arm drag". Empty when nothing was picked. */
export function workedOnLine(row: Pick<MartialArtsLog, 'discipline' | 'workedOn'>): string {
  return (row.workedOn ?? [])
    .map((t) => (t.types.length > 0 ? `${t.name}: ${t.types.join(', ')}` : t.name))
    .join(row.discipline === 'wrestling' ? ', ' : ' · ');
}

/** Upserts skip missing fields, so cleared ones must go up as null or the server keeps the old ones. */
export function classPushPayload(row: MartialArtsLog): Record<string, unknown> {
  return toRemote({
    ...row,
    notes: row.notes ?? null,
    giStyle: row.giStyle ?? null,
    workedOn: row.workedOn ?? null,
  });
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
    return [{ id: newId(), date, discipline: id, durationMin: entry.durationMin, ...(notes ? { notes } : {}), ...detailsFor(id, entry), loggedAt }];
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

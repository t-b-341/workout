import { getDb } from './db';
import { localDelete, localUpsert } from './sync';
import type { Complex, Lift, QueuedMovement, QueuedWorkout } from './types';

export type QueueDraft = Pick<QueuedWorkout, 'tier' | 'label' | 'movements' | 'complexId'>;

let lastWrite: Promise<unknown> = Promise.resolve();

/** Queue writes read positions first, so they run one at a time: quick taps can't interleave. */
function inTurn<T>(write: () => Promise<T>): Promise<T> {
  const run = lastWrite.then(write);
  lastWrite = run.catch(() => undefined);
  return run;
}

const readQueue = () => getDb().workout_queue.orderBy('sortOrder').toArray();

async function put(row: Omit<QueuedWorkout, 'updatedAt'>): Promise<void> {
  await localUpsert('workout_queue', { ...row, updatedAt: new Date().toISOString() });
}

async function nextPosition(): Promise<number> {
  return ((await readQueue()).at(-1)?.sortOrder ?? -1) + 1;
}

export function addToQueue(draft: QueueDraft): Promise<string> {
  const id = `qw-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  return inTurn(async () => {
    await put({ ...draft, label: draft.label.trim(), id, sortOrder: await nextPosition() });
    return id;
  });
}

/** Saves an edit. If the workout was removed meanwhile (another device), it goes back at the end. */
export function updateQueued(id: string, draft: QueueDraft): Promise<void> {
  return inTurn(async () => {
    const existing = await getDb().workout_queue.get(id);
    await put({
      ...existing,
      ...draft,
      label: draft.label.trim(),
      id,
      sortOrder: existing?.sortOrder ?? (await nextPosition()),
    });
  });
}

/** Rows whose position changes when `id` moves up (-1) or down (1). `rows` is in queue order. */
export function movedRows(rows: QueuedWorkout[], id: string, delta: -1 | 1): QueuedWorkout[] {
  const from = rows.findIndex((r) => r.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= rows.length) return [];
  const next = [...rows];
  [next[from], next[to]] = [next[to], next[from]];
  return next.map((r, i) => ({ ...r, sortOrder: i })).filter((r, i) => next[i].sortOrder !== r.sortOrder);
}

export function moveQueued(id: string, delta: -1 | 1): Promise<void> {
  return inTurn(async () => {
    for (const row of movedRows(await readQueue(), id, delta)) await put(row);
  });
}

export function removeQueued(id: string, opts: { undo?: boolean } = {}): Promise<void> {
  return inTurn(() => localDelete('workout_queue', id, opts.undo ? { undoLabel: 'Queued workout' } : {}));
}

export function clearQueue(): Promise<void> {
  return inTurn(async () => {
    for (const row of await readQueue()) await localDelete('workout_queue', row.id);
  });
}

/** Setup-screen state for a queued workout, keyed by movement position. */
export function queuedSetup(row: QueuedWorkout) {
  const { movements, complexId } = row;
  if (complexId) {
    const complex: Complex = {
      id: complexId,
      userId: row.userId ?? '',
      label: row.label,
      elements: movements.map((m) => ({ liftId: m.liftId, reps: m.repMax })),
      notes: '',
      updatedAt: row.updatedAt,
    };
    return {
      liftIds: [],
      movements: {},
      sets: {},
      schemeText: {},
      complex,
      complexWeight: movements[0]?.weight ?? 0,
    };
  }
  const byIndex = <T,>(value: (m: QueuedMovement) => T): Record<number, T> =>
    Object.fromEntries(movements.map((m, i) => [i, value(m)]));
  return {
    liftIds: movements.map((m) => m.liftId),
    movements: byIndex((m) => m),
    sets: byIndex((m) => m.sets),
    // A rep range was never typed, so its box stays empty and `movements` supplies the numbers.
    schemeText: Object.fromEntries(
      movements.flatMap((m, i) => (m.repMin === m.repMax ? [[i, `${m.weight}x${m.sets}x${m.repMax}`]] : [])),
    ) as Record<number, string>,
    complex: null,
    complexWeight: 0,
  };
}

export function queuedTitle(
  row: Pick<QueuedWorkout, 'label' | 'movements'>,
  liftName: (id: string) => string,
): string {
  return row.label || row.movements.map((m) => liftName(m.liftId)).join(' + ');
}

/** "8×2 @ 315 lb" */
export function schemeSummary(
  m: Omit<QueuedMovement, 'liftId'>,
  lift: Pick<Lift, 'loadUnit' | 'repUnit'>,
): string {
  const reps = m.repMin === m.repMax ? m.repMax : `${m.repMin}–${m.repMax}`;
  const time = lift.repUnit === 'seconds' ? ' sec' : lift.repUnit === 'minutes' ? ' min' : '';
  const load = lift.loadUnit === 'none' ? '' : ` @ ${m.weight}${lift.loadUnit === 'lb' ? ' lb' : ''}`;
  return `${m.sets}×${reps}${time}${load}`;
}

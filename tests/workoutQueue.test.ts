import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QueuedMovement, QueuedWorkout } from '@/lib/types';

const store = vi.hoisted(() => ({ rows: new Map<string, unknown>(), deletes: [] as unknown[][] }));

vi.mock('../src/lib/db', () => ({
  getDb: () => ({
    workout_queue: {
      get: async (id: string) => store.rows.get(id),
      orderBy: () => ({
        toArray: async () =>
          (structuredClone([...store.rows.values()]) as QueuedWorkout[]).sort(
            (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
          ),
      }),
    },
  }),
}));

vi.mock('../src/lib/sync', () => ({
  localUpsert: async (table: string, row: { id: string }) => {
    expect(table).toBe('workout_queue');
    await Promise.resolve();
    store.rows.set(row.id, row);
  },
  localDelete: async (...args: [string, string, unknown?]) => {
    store.deletes.push(args);
    store.rows.delete(args[1]);
  },
}));

import { fromRemote, toRemote } from '@/lib/syncCodec';
import {
  addToQueue,
  clearQueue,
  moveQueued,
  movedRows,
  queuedSetup,
  queuedTitle,
  removeQueued,
  schemeSummary,
  updateQueued,
} from '@/lib/workoutQueue';

const dl: QueuedMovement = { liftId: 'dl', weight: 315, sets: 8, repMin: 2, repMax: 2 };
const row: QueuedMovement = { liftId: 'bbr', weight: 135, sets: 1, repMin: 1, repMax: 2 };
const draft = (label: string, movements = [dl]) => ({ tier: 'coffee' as const, label, movements });
const queue = () => ([...store.rows.values()] as QueuedWorkout[]).sort((a, b) => a.sortOrder - b.sortOrder);
const labels = () => queue().map((r) => r.label);

beforeEach(() => {
  store.rows.clear();
  store.deletes.length = 0;
});

describe('queue storage', () => {
  it('adds each workout at the end', async () => {
    await Promise.all([addToQueue(draft('A')), addToQueue(draft('B')), addToQueue(draft(' C '))]);
    expect(labels()).toEqual(['A', 'B', 'C']);
    expect(new Set(queue().map((r) => r.sortOrder)).size).toBe(3);
  });

  it('edits in place and keeps the position', async () => {
    const a = await addToQueue(draft('A'));
    await addToQueue(draft('B'));
    await updateQueued(a, draft('A2', [row]));
    expect(labels()).toEqual(['A2', 'B']);
    expect(queue()[0]).toMatchObject({ id: a, movements: [row] });
  });

  it('keeps an edit to a workout that was removed meanwhile, at the end', async () => {
    const a = await addToQueue(draft('A'));
    await addToQueue(draft('B'));
    await removeQueued(a);
    await updateQueued(a, draft('A2'));
    expect(labels()).toEqual(['B', 'A2']);
  });

  it('applies two quick moves in turn', async () => {
    await addToQueue(draft('A'));
    await addToQueue(draft('B'));
    const c = await addToQueue(draft('C'));
    await Promise.all([moveQueued(c, -1), moveQueued(c, -1)]);
    expect(labels()).toEqual(['C', 'A', 'B']);
    await moveQueued(c, 1);
    expect(labels()).toEqual(['A', 'C', 'B']);
  });

  it('offers undo for a delete but not when a finished workout leaves the queue', async () => {
    const a = await addToQueue(draft('A'));
    const b = await addToQueue(draft('B'));
    await removeQueued(a, { undo: true });
    await removeQueued(b);
    expect(store.deletes).toEqual([
      ['workout_queue', a, { undoLabel: 'Queued workout' }],
      ['workout_queue', b, {}],
    ]);
  });

  it('clears everything', async () => {
    await addToQueue(draft('A'));
    await addToQueue(draft('B'));
    await clearQueue();
    expect(queue()).toEqual([]);
  });
});

describe('movedRows', () => {
  const rows = ['a', 'b', 'c'].map((id) => ({ id, sortOrder: 5 }) as QueuedWorkout);

  it('separates tied positions, which two devices adding at once can cause', () => {
    const changed = movedRows(rows, 'c', -1);
    expect(changed.map((r) => [r.id, r.sortOrder])).toEqual([['a', 0], ['c', 1], ['b', 2]]);
  });

  it('ignores a move past either end and an unknown workout', () => {
    expect(movedRows(rows, 'a', -1)).toEqual([]);
    expect(movedRows(rows, 'c', 1)).toEqual([]);
    expect(movedRows(rows, 'x', 1)).toEqual([]);
  });
});

describe('queuedSetup', () => {
  const base = { id: 'q', tier: 'coffee', label: 'Day', sortOrder: 0, updatedAt: '' } as const;

  it('fills the setup screen, keeping the queued weight of a movement nobody typed', () => {
    expect(queuedSetup({ ...base, movements: [dl, row] })).toEqual({
      liftIds: ['dl', 'bbr'],
      movements: { 0: dl, 1: row },
      sets: { 0: 8, 1: 1 },
      schemeText: { 0: '315x8x2' },
      complex: null,
      complexWeight: 0,
    });
  });

  it('brings a complex back as a complex', () => {
    const movements = [
      { liftId: 'cl', weight: 185, sets: 1, repMin: 1, repMax: 1 },
      { liftId: 'front_squat', weight: 185, sets: 1, repMin: 2, repMax: 2 },
    ];
    expect(queuedSetup({ ...base, movements, complexId: 'cx' })).toMatchObject({
      liftIds: [],
      complex: { id: 'cx', label: 'Day', elements: [{ liftId: 'cl', reps: 1 }, { liftId: 'front_squat', reps: 2 }] },
      complexWeight: 185,
    });
  });

  it('survives a sync round trip', () => {
    const local: QueuedWorkout = { ...base, movements: [dl, row] };
    const back = fromRemote<QueuedWorkout>({ ...toRemote(local), complex_id: null });
    expect(back).toEqual(local);
    expect(back.complexId).toBeUndefined();
  });
});

describe('text', () => {
  it('names an unnamed workout after its lifts', () => {
    const name = (id: string) => ({ dl: 'Deadlift', bbr: 'Row' })[id] ?? id;
    expect(queuedTitle({ label: '', movements: [dl, row] }, name)).toBe('Deadlift + Row');
    expect(queuedTitle({ label: 'Heavy', movements: [dl] }, name)).toBe('Heavy');
  });

  it('shows weight only when there is one, and time units', () => {
    expect(schemeSummary(dl, { loadUnit: 'lb', repUnit: 'reps' })).toBe('8×2 @ 315 lb');
    expect(schemeSummary(row, { loadUnit: 'lb', repUnit: 'reps' })).toBe('1×1–2 @ 135 lb');
    expect(schemeSummary({ ...dl, weight: 0, sets: 3, repMin: 45, repMax: 45 }, { loadUnit: 'none', repUnit: 'seconds' })).toBe('3×45 sec');
  });
});

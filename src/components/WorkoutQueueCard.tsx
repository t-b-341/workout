'use client';

import { useState } from 'react';
import { clearQueue, moveQueued, queuedTitle, removeQueued, schemeSummary } from '@/lib/workoutQueue';
import type { Lift, QueuedWorkout } from '@/lib/types';

const SMALL_BUTTON = 'h-10 rounded-lg bg-zinc-800 border border-zinc-700 text-sm text-zinc-300 disabled:opacity-30';

type Props = {
  queue: QueuedWorkout[];
  liftById: Map<string, Lift>;
  onStart: (row: QueuedWorkout) => void;
  onEdit: (row: QueuedWorkout) => void;
};

export function WorkoutQueueCard({ queue, liftById, onStart, onEdit }: Props) {
  const [confirmClear, setConfirmClear] = useState(false);
  const liftName = (id: string) => liftById.get(id)?.name ?? id;

  if (queue.length === 0) return null;

  return (
    <section aria-label="Workout queue" className="space-y-2">
      <div className="flex items-center justify-between gap-2 min-h-10">
        <h2 className="text-xs text-zinc-500 uppercase tracking-wider">Up next ({queue.length})</h2>
        {confirmClear ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-400">
              Remove {queue.length === 1 ? 'the queued workout' : `all ${queue.length} workouts`}?
            </span>
            <button
              type="button"
              onClick={() => {
                void clearQueue();
                setConfirmClear(false);
              }}
              className="h-10 px-3 rounded-lg bg-rose-900 text-rose-200 text-sm"
            >
              Clear
            </button>
            <button type="button" onClick={() => setConfirmClear(false)} className={`${SMALL_BUTTON} px-3`}>
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="h-10 px-2 text-sm text-zinc-400 underline underline-offset-2"
          >
            Clear queue
          </button>
        )}
      </div>
      <ol className="space-y-2">
        {queue.map((row, i) => {
          const title = queuedTitle(row, liftName);
          return (
            <li key={row.id} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-medium text-zinc-100 break-words">{title}</h3>
                  <ul className="mt-0.5 text-sm text-zinc-500">
                    {row.movements.map((m, j) => {
                      const lift = liftById.get(m.liftId);
                      return (
                        <li key={j}>
                          {liftName(m.liftId)}
                          {lift && ` ${schemeSummary(m, lift)}`}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => void moveQueued(row.id, -1)}
                    aria-label={`Move ${title} up`}
                    className={`${SMALL_BUTTON} w-10`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={i === queue.length - 1}
                    onClick={() => void moveQueued(row.id, 1)}
                    aria-label={`Move ${title} down`}
                    className={`${SMALL_BUTTON} w-10`}
                  >
                    ↓
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onStart(row)}
                  aria-label={`Start ${title}`}
                  className="flex-1 h-10 rounded-lg bg-amber-500 text-zinc-950 text-sm font-medium"
                >
                  Start
                </button>
                <button type="button" onClick={() => onEdit(row)} aria-label={`Edit ${title}`} className={`${SMALL_BUTTON} px-4`}>
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void removeQueued(row.id, { undo: true })}
                  aria-label={`Delete ${title}`}
                  className={`${SMALL_BUTTON} px-4`}
                >
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

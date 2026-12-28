'use client';

import Link from 'next/link';
import { useAllCardio } from '@/lib/hooks';
import type { WorkoutId } from '@/lib/programFormat';
import { cardioDoneOn } from '@/lib/programSchedule';
import { todayIso } from '@/lib/time';

export const OFF_DAY_LABEL = { cardio: 'Cardio day', rest: 'Rest day' } as const;

/** Today's plan on a cardio or rest day (task 024). A workout is still one tap away. */
export function OffDayCard({
  kind,
  nextWorkout,
  onTrainInstead,
}: {
  kind: 'cardio' | 'rest';
  nextWorkout: WorkoutId | null;
  onTrainInstead: (id: WorkoutId) => void;
}) {
  const cardio = useAllCardio();
  const done = kind === 'cardio' && cardioDoneOn(cardio ?? [], todayIso());
  const label = OFF_DAY_LABEL[kind];

  return (
    <section aria-label={label} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
      <h2 className="text-lg font-medium text-zinc-100">{done ? `${label} · done` : label}</h2>
      {kind === 'rest' && <p className="text-sm text-zinc-500">Nothing planned today.</p>}
      {kind === 'cardio' && !done && (
        <Link
          href="/cardio"
          className="flex h-12 w-full items-center justify-center rounded-xl bg-amber-500 text-sm font-semibold text-zinc-950"
        >
          Log cardio
        </Link>
      )}
      {nextWorkout && (
        <button
          type="button"
          onClick={() => onTrainInstead(nextWorkout)}
          className="h-11 w-full rounded-xl border border-zinc-700 bg-zinc-800 text-sm text-zinc-300"
        >
          Do {nextWorkout} instead
        </button>
      )}
    </section>
  );
}

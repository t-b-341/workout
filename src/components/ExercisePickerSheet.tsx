'use client';

import { useMemo, useRef } from 'react';
import { groupLiftsByFamily, movementFamily } from '@/lib/movementFamilies';
import type { Lift } from '@/lib/types';

type Props = {
  title: string;
  subtitle: string;
  lifts: Lift[];
  /** When swapping, this lift's family is listed first. */
  currentLift?: Lift;
  onPick: (lift: Lift) => void;
  onClose: () => void;
};

/** Every exercise, grouped by movement family, with buttons that jump to a family. */
export function ExercisePickerSheet({ title, subtitle, lifts, currentLift, onPick, onClose }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(
    () => groupLiftsByFamily(lifts, currentLift && movementFamily(currentLift)),
    [lifts, currentLift],
  );

  function jumpTo(index: number) {
    const list = listRef.current;
    const section = list?.children[index];
    if (!list || !section) return;
    list.scrollTop += section.getBoundingClientRect().top - list.getBoundingClientRect().top;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-zinc-950 max-h-[85dvh] flex flex-col"
      >
        <div className="p-4 pb-3 border-b border-zinc-800 shrink-0 space-y-3">
          <div>
            <h3 className="text-lg font-semibold text-zinc-100">{title}</h3>
            <p className="text-xs text-zinc-500 mt-1">{subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g, i) => (
              <button
                key={g.family}
                type="button"
                onClick={() => jumpTo(i)}
                className="h-9 px-3 rounded-full bg-zinc-800 border border-zinc-700 text-xs text-zinc-300"
              >
                {g.family}
              </button>
            ))}
          </div>
        </div>
        <div ref={listRef} className="overflow-y-auto overscroll-contain px-2 pb-6">
          {groups.map((g) => (
            <section key={g.family}>
              <h4 className="sticky top-0 bg-zinc-950 px-3 pt-3 pb-1 text-xs text-zinc-500 uppercase tracking-wider">
                {g.family}
              </h4>
              <div className="divide-y divide-zinc-800">
                {g.lifts.map((lift) => (
                  <button
                    key={lift.id}
                    type="button"
                    data-lift-id={lift.id}
                    onClick={() => onPick(lift)}
                    className="w-full text-left px-3 py-3 text-sm text-zinc-200 hover:bg-zinc-900 rounded-lg"
                  >
                    {lift.name}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

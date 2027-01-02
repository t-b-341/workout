'use client';

import { useEffect } from 'react';
import { CHECKIN_GROUPS, toggleCheckinItemHidden } from '@/lib/checkinItems';

/** Switches for what shows on Daily Check-In. */
export function CheckinItemsSheet({ hidden, onClose }: { hidden: readonly string[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center p-0 sm:p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkin-items-title"
        data-testid="checkin-items-sheet"
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl max-h-[min(92dvh,760px)] flex flex-col"
      >
        <div className="p-4 border-b border-zinc-800 shrink-0 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="checkin-items-title" className="text-lg font-semibold text-zinc-100">
              Show on Daily Check-In
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Today doesn&apos;t change, and nothing you logged is deleted. Applies on all your devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 h-11 px-4 rounded-xl bg-amber-500 text-sm font-semibold text-zinc-950"
          >
            Done
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-4 space-y-4">
          {CHECKIN_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="text-xs uppercase tracking-wider text-zinc-500">{group.title}</h3>
              {group.items.map(({ id, label }) => {
                const shown = !hidden.includes(id);
                return (
                  <div key={id} className="flex min-h-11 items-center justify-between gap-3">
                    <span className="text-sm text-zinc-200">{label}</span>
                    <button
                      type="button"
                      aria-pressed={shown}
                      aria-label={shown ? `Hide ${label}` : `Show ${label}`}
                      onClick={() => void toggleCheckinItemHidden(id)}
                      className={`shrink-0 h-9 w-14 rounded-full relative transition-colors ${shown ? 'bg-amber-500' : 'bg-zinc-700'}`}
                    >
                      <span className={`absolute top-1 h-7 w-7 rounded-full bg-zinc-950 transition-[left] ${shown ? 'left-6' : 'left-1'}`} />
                    </button>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

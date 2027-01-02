'use client';

import { useEffect } from 'react';

type ItemGroup<Id extends string> = {
  /** Omit for a single plain list. */
  title?: string;
  items: readonly { id: Id; label: string }[];
};

/** A switch per item for what a page shows: Daily Check-In rows, History categories. */
export function VisibleItemsSheet<Id extends string>({
  title,
  note,
  groups,
  hidden,
  keepOne = false,
  onToggle,
  onShowAll,
  onClose,
}: {
  title: string;
  note: string;
  groups: readonly ItemGroup<Id>[];
  hidden: readonly string[];
  /** Locks the switch of the last item shown. */
  keepOne?: boolean;
  onToggle: (id: Id) => void;
  /** Omit for no Show all button. */
  onShowAll?: () => void;
  onClose: () => void;
}) {
  const items = groups.flatMap((group) => group.items);
  const shownCount = items.filter((item) => !hidden.includes(item.id)).length;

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
        aria-labelledby="visible-items-title"
        data-testid="visible-items-sheet"
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl max-h-[min(92dvh,760px)] flex flex-col"
      >
        <div className="p-4 border-b border-zinc-800 shrink-0 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="visible-items-title" className="text-lg font-semibold text-zinc-100">
              {title}
            </h2>
            <p className="text-xs text-zinc-500 mt-1">{note}</p>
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
          {onShowAll && (
            <button
              type="button"
              disabled={shownCount === items.length}
              onClick={onShowAll}
              className="h-11 w-full rounded-xl border border-zinc-700 bg-zinc-900 text-sm font-medium text-zinc-100 disabled:opacity-40"
            >
              Show all
            </button>
          )}
          {groups.map((group, i) => (
            <section key={group.title ?? i}>
              {group.title && <h3 className="text-xs uppercase tracking-wider text-zinc-500">{group.title}</h3>}
              {group.items.map(({ id, label }) => {
                const shown = !hidden.includes(id);
                return (
                  <div key={id} className="flex min-h-11 items-center justify-between gap-3">
                    <span className="text-sm text-zinc-200">{label}</span>
                    <button
                      type="button"
                      aria-pressed={shown}
                      disabled={keepOne && shown && shownCount === 1}
                      aria-label={shown ? `Hide ${label}` : `Show ${label}`}
                      onClick={() => onToggle(id)}
                      className={`shrink-0 h-9 w-14 rounded-full relative transition-colors disabled:opacity-40 ${shown ? 'bg-amber-500' : 'bg-zinc-700'}`}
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

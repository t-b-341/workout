'use client';

import { useEffect, useRef, useState } from 'react';
import {
  SUPPLEMENT_ITEMS,
  saveSupplements,
  type SupplementId,
  useSupplementsForDate,
} from '@/lib/supplements';
import { addDaysIso, fmtDate, todayIso } from '@/lib/time';
import { CollapsibleCard } from './CollapsibleCard';

type Props = { date: string };

function anyTaken(taken: Record<SupplementId, boolean>): boolean {
  return SUPPLEMENT_ITEMS.some(({ id }) => taken[id]);
}

/** Supplements row. Asks about yesterday, because today isn't over yet. */
export function SupplementsYesterdayRow({ sectionId }: { sectionId: string }) {
  const date = addDaysIso(todayIso(), -1);
  const row = useSupplementsForDate(date);
  const count = row ? SUPPLEMENT_ITEMS.filter(({ id }) => row[id]).length : 0;
  return (
    <CollapsibleCard
      sectionId={sectionId}
      title="Supplements yesterday"
      summary={count === 0 ? 'Not logged' : `${count} of ${SUPPLEMENT_ITEMS.length}`}
    >
      <SupplementsCard key={date} date={date} />
    </CollapsibleCard>
  );
}

function SupplementsCard({ date }: Props) {
  const stored = useSupplementsForDate(date);
  const [taken, setTaken] = useState<Record<SupplementId, boolean>>(() => ({
    zma: stored?.zma ?? false,
    d3k2: stored?.d3k2 ?? false,
    multi: stored?.multi ?? false,
    creatine: stored?.creatine ?? false,
  }));
  const rowExists = useRef(false);

  useEffect(() => {
    rowExists.current = stored != null;
  }, [stored]);

  useEffect(() => {
    // Dexie live query hydrates async — sync local checkbox state when the row loads or edits land.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from IndexedDB
    setTaken({
      zma: stored?.zma ?? false,
      d3k2: stored?.d3k2 ?? false,
      multi: stored?.multi ?? false,
      creatine: stored?.creatine ?? false,
    });
  }, [date, stored?.zma, stored?.d3k2, stored?.multi, stored?.creatine]);

  const allDone = taken.zma && taken.d3k2 && taken.multi && taken.creatine;

  function toggle(id: SupplementId, checked: boolean) {
    setTaken((prev) => {
      const next = { ...prev, [id]: checked };
      if (anyTaken(next) || rowExists.current || stored) {
        rowExists.current = true;
        void saveSupplements(date, { taken: next });
      }
      return next;
    });
  }

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-medium">What did you take yesterday, {fmtDate(date)}?</div>
        {allDone && (
          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            All done
          </span>
        )}
      </div>
      <div className="space-y-2">
        {SUPPLEMENT_ITEMS.map(({ id, label }) => (
          <label
            key={id}
            className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer"
          >
            <input
              type="checkbox"
              className="rounded border-zinc-600"
              checked={taken[id]}
              onChange={(e) => toggle(id, e.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

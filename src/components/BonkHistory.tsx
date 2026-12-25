'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import { classifyBonkDays } from '@/lib/bonkPatterns';
import { localDelete } from '@/lib/sync';
import { fmtDate } from '@/lib/time';
import type { BonkCheckin, BonkDrink } from '@/lib/types';
import { usePagedList } from '@/lib/usePagedList';
import { BonkCheckInSheet } from './BonkCheckInSheet';
import { BonkDrinkList } from './BonkDrinkList';
import { BonkPatternsCard } from './BonkPatternsCard';

const clock = (iso: string) => format(new Date(iso), 'h:mmaaa');
const drinkCount = (n: number) => `${n} drink${n === 1 ? '' : 's'}`;

/** History → Bonk: patterns, then every check-in and tapped drink by day. */
export function BonkHistory({ entries, drinks }: { entries: BonkCheckin[]; drinks: BonkDrink[] }) {
  const [editing, setEditing] = useState<BonkCheckin | null>(null);
  const days = classifyBonkDays(entries, drinks);
  const byDate = new Map<string, { rows: BonkCheckin[]; tapped: BonkDrink[] }>();
  const dayOf = (date: string) => {
    const found = byDate.get(date) ?? { rows: [], tapped: [] };
    byDate.set(date, found);
    return found;
  };
  for (const e of entries) dayOf(e.date).rows.push(e);
  for (const d of drinks) dayOf(d.date).tapped.push(d);
  const paged = usePagedList([...byDate].sort(([a], [b]) => b.localeCompare(a)), 14);

  if (byDate.size === 0) {
    return <div className="text-zinc-500 text-sm">No Bonk Check-ins yet. The button is at the top of Today.</div>;
  }

  return (
    <div className="space-y-3">
      <BonkPatternsCard entries={entries} drinks={drinks} />
      {editing && <BonkCheckInSheet key={editing.id} entry={editing} onClose={() => setEditing(null)} />}
      {paged.visible.map(([date, { rows, tapped }]) => {
        const day = days.get(date);
        return (
          <section key={date} aria-label={fmtDate(date)} className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="font-medium">{fmtDate(date)}</h3>
              <span className="text-xs text-zinc-400">
                {day ? (day.drank ? drinkCount(day.drinks) : 'No drinks') : 'Evening not logged'}
              </span>
            </div>
            <BonkDrinkList drinks={tapped} />
            {rows.map((e) => (
              <div key={e.id} data-testid="bonk-entry" className="border-t border-zinc-800 pt-3 space-y-1 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-200">
                    Desire {e.desire} · {e.drank ? drinkCount(e.drinks ?? 0) : 'didn’t drink'}
                  </span>
                  <span className="shrink-0">
                    <button type="button" onClick={() => setEditing(e)} className="h-11 px-3 text-xs text-zinc-300">
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void localDelete('bonk_checkins', e.id, { undoLabel: 'Bonk Check-in' })}
                      className="h-11 px-3 text-xs text-rose-400"
                    >
                      Delete
                    </button>
                  </span>
                </div>
                <div className="text-xs text-zinc-500">
                  {[
                    `Logged ${format(new Date(e.loggedAt), 'EEE h:mmaaa')}`,
                    e.lastDrinkAt && `last drink ${clock(e.lastDrinkAt)}`,
                    e.context?.join(', '),
                    e.helped && `helped: ${e.helped.join(', ')}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                {e.note && <div className="text-xs text-zinc-400">{e.note}</div>}
              </div>
            ))}
          </section>
        );
      })}
      {paged.nextCount > 0 && (
        <button
          type="button"
          onClick={paged.showMore}
          className="w-full h-11 rounded-xl border border-zinc-700 bg-zinc-900 text-sm font-medium text-zinc-100"
        >
          Show {paged.nextCount} more days
        </button>
      )}
    </div>
  );
}

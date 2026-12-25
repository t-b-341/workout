'use client';

import { eveningTimeToIso, timeInputValue } from '@/lib/bonkCheckin';
import { flushDirty, localDelete, localUpsert } from '@/lib/sync';
import type { BonkDrink } from '@/lib/types';

async function saveTime(drink: BonkDrink, time: string) {
  if (!time || time === timeInputValue(drink.loggedAt)) return;
  await localUpsert('bonk_drinks', { ...drink, loggedAt: eveningTimeToIso(drink.date, time) });
  await flushDirty().catch(() => {});
}

async function remove(drink: BonkDrink) {
  await localDelete('bonk_drinks', drink.id, { undoLabel: 'Drink' });
  await flushDirty().catch(() => {});
}

/** Tapped drinks (task 018), newest first. Each time can be corrected; each drink removed with undo. */
export function BonkDrinkList({ drinks }: { drinks: readonly BonkDrink[] }) {
  if (drinks.length === 0) return null;
  const sorted = [...drinks].sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt));
  return (
    <ul aria-label="Drinks logged" className="space-y-2">
      {sorted.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-2">
          {/* Saved on blur, so half-typed times are never stored. The key resets it when the time changes elsewhere. */}
          <input
            key={d.loggedAt}
            type="time"
            aria-label="Drink time"
            defaultValue={timeInputValue(d.loggedAt)}
            onBlur={(e) => void saveTime(d, e.target.value)}
            className="h-11 rounded-lg bg-zinc-900 border border-zinc-800 px-3 text-sm text-zinc-200"
          />
          <button type="button" onClick={() => void remove(d)} className="h-11 px-3 text-xs text-rose-400">
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}

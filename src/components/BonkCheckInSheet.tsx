'use client';

import { useEffect, useState } from 'react';
import {
  BONK_CONTEXT,
  BONK_HELPED,
  asksWhatHelped,
  bonkDayOptions,
  buildBonkRow,
  defaultBonkDate,
  drinksSinceLastCheckin,
  timeInputValue,
} from '@/lib/bonkCheckin';
import type { Scale5 } from '@/lib/checkinFlow';
import { useAllBonkCheckins, useAllBonkDrinks } from '@/lib/hooks';
import { flushDirty, localUpsert } from '@/lib/sync';
import { fmtDate } from '@/lib/time';
import type { BonkCheckin } from '@/lib/types';
import { BonkDrinkList } from './BonkDrinkList';
import { ReadinessScale } from './ReadinessForm';

const chip = (on: boolean) =>
  `h-11 px-3 rounded-lg text-sm font-medium border transition-colors ${
    on ? 'bg-amber-600 border-amber-500 text-zinc-950' : 'bg-zinc-800 border-zinc-700 text-zinc-300'
  }`;

function Chips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <div className="text-sm text-zinc-400">
        {label} <span className="text-xs text-zinc-500">optional</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])}
              className={chip(on)}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Bonk Check-in (tasks 017, 018): a one-tap drink counter, then desire to drink and any drinks.
 * Pass `entry` to edit a saved check-in; the counter and prefill are for new ones only.
 */
export function BonkCheckInSheet({ entry, onClose }: { entry?: BonkCheckin; onClose: () => void }) {
  const [loggedAt] = useState(() => (entry ? new Date(entry.loggedAt) : new Date()));
  const { today, lastNight } = bonkDayOptions(loggedAt);
  const [date, setDate] = useState(entry?.date ?? defaultBonkDate(loggedAt));
  const [desire, setDesire] = useState<number>(entry?.desire ?? 0);
  // null = not answered here, so tapped drinks fill it in.
  const [drankAnswer, setDrank] = useState<boolean | null>(entry?.drank ?? null);
  const [drinksAnswer, setDrinks] = useState<number | null>(entry ? (entry.drinks ?? 1) : null);
  const [lastDrinkAnswer, setLastDrinkTime] = useState<string | null>(entry ? timeInputValue(entry.lastDrinkAt) : null);
  const [helped, setHelped] = useState(entry?.helped ?? []);
  const [context, setContext] = useState(entry?.context ?? []);
  const [note, setNote] = useState(entry?.note ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const allDrinks = useAllBonkDrinks() ?? [];
  const checkins = useAllBonkCheckins();
  const uncounted = entry || !checkins ? [] : drinksSinceLastCheckin(allDrinks, checkins, date);
  const drank = drankAnswer ?? (uncounted.length > 0 ? true : null);
  const drinks = drinksAnswer ?? Math.max(1, uncounted.length);
  const lastDrinkTime = lastDrinkAnswer ?? timeInputValue(uncounted.at(-1)?.loggedAt);
  const dayDrinks = allDrinks.filter((d) => d.date === date);
  // A tap is stamped now, so it only makes sense on the current evening's list.
  const canTap = date === defaultBonkDate(loggedAt);

  async function addDrink() {
    const now = new Date();
    setDate(defaultBonkDate(now));
    setDrank(null);
    setDrinks(null);
    setLastDrinkTime(null);
    await localUpsert('bonk_drinks', {
      id: `drink-${crypto.randomUUID()}`,
      date: defaultBonkDate(now),
      loggedAt: now.toISOString(),
    });
    await flushDirty().catch(() => {});
  }

  async function save() {
    if (desire === 0 || drank === null) return;
    setBusy(true);
    try {
      await localUpsert(
        'bonk_checkins',
        buildBonkRow({
          id: entry?.id ?? `bonk-${crypto.randomUUID()}`,
          // When saved, not opened: it covers drinks tapped while the sheet was open.
          loggedAt: entry?.loggedAt ?? new Date().toISOString(),
          date,
          desire: desire as Scale5,
          drank,
          drinks,
          lastDrinkTime,
          helped,
          context,
          note,
        }),
      );
      await flushDirty().catch(() => {});
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const dayChoices = [
    { value: today, label: entry ? fmtDate(today) : 'Today' },
    { value: lastNight, label: entry ? fmtDate(lastNight) : 'Last night' },
  ];

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center p-0 sm:p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bonk-sheet-title"
        data-testid="bonk-sheet"
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl max-h-[min(92dvh,760px)] flex flex-col mb-14 sm:mb-0"
      >
        <div className="p-4 border-b border-zinc-800 shrink-0 flex items-center justify-between gap-2">
          <h2 id="bonk-sheet-title" className="text-lg font-semibold text-zinc-100">
            {entry ? 'Edit Bonk Check-in' : 'Bonk Check-in'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-200 text-xl leading-none px-2"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-4 space-y-5">
          <div role="group" aria-label="Day" className="grid grid-cols-2 gap-2">
            {dayChoices.map((d) => (
              <button
                key={d.value}
                type="button"
                aria-pressed={date === d.value}
                onClick={() => setDate(d.value)}
                className={chip(date === d.value)}
              >
                {d.label}
              </button>
            ))}
          </div>

          {!entry && (canTap || dayDrinks.length > 0) && (
            <section aria-label="Drink counter" className="rounded-2xl border border-zinc-800 p-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-zinc-300" aria-live="polite">
                  {dayDrinks.length === 0
                    ? 'No drinks tapped'
                    : `${dayDrinks.length} drink${dayDrinks.length === 1 ? '' : 's'} tapped`}
                </span>
                {canTap && (
                  <button
                    type="button"
                    onClick={() => void addDrink()}
                    className="h-12 px-5 rounded-xl bg-zinc-100 text-zinc-950 font-semibold"
                  >
                    + 1 drink
                  </button>
                )}
              </div>
              <BonkDrinkList drinks={dayDrinks} />
            </section>
          )}

          <ReadinessScale label="Desire to drink" value={desire} onChange={setDesire} lowLabel="None" highLabel="Very strong" />

          <div role="group" aria-label="Did you drink?" className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-zinc-400">Did you drink?</span>
              <span className="text-xs text-zinc-500">since your last Bonk Check-in</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={drank === false} onClick={() => setDrank(false)} className={chip(drank === false)}>
                No
              </button>
              <button type="button" aria-pressed={drank === true} onClick={() => setDrank(true)} className={chip(drank === true)}>
                Yes
              </button>
            </div>
          </div>

          {drank && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-zinc-400">
                  How many? <span className="text-xs text-zinc-500">standard drinks</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Fewer drinks"
                    disabled={drinks <= 1}
                    onClick={() => setDrinks(drinks - 1)}
                    className="h-11 w-11 rounded-lg bg-zinc-800 text-lg disabled:opacity-40"
                  >
                    −
                  </button>
                  <output aria-label="Drinks" className="w-8 text-center font-mono text-zinc-100">
                    {drinks}
                  </output>
                  <button
                    type="button"
                    aria-label="More drinks"
                    onClick={() => setDrinks(drinks + 1)}
                    className="h-11 w-11 rounded-lg bg-zinc-800 text-lg"
                  >
                    +
                  </button>
                </div>
              </div>
              <label className="flex items-center justify-between gap-3 text-sm text-zinc-400">
                <span>
                  Last drink <span className="text-xs text-zinc-500">optional</span>
                </span>
                <input
                  type="time"
                  value={lastDrinkTime}
                  onChange={(e) => setLastDrinkTime(e.target.value)}
                  className="h-11 rounded-lg bg-zinc-900 border border-zinc-800 px-3 text-sm text-zinc-200"
                />
              </label>
            </div>
          )}

          {asksWhatHelped(desire, drank) && (
            <Chips label="What helped?" options={BONK_HELPED} value={helped} onChange={setHelped} />
          )}
          <Chips label="What was going on?" options={BONK_CONTEXT} value={context} onChange={setContext} />

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional)"
            aria-label="Note"
            className="block w-full h-11 rounded-lg bg-zinc-900 border border-zinc-800 px-3 text-sm text-zinc-200 placeholder:text-zinc-600"
          />

          <button
            type="button"
            onClick={() => void save()}
            disabled={busy || desire === 0 || drank === null}
            className="w-full h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

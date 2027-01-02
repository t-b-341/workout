'use client';

import { useState } from 'react';
import {
  buildClassRows,
  classTitle,
  DEFAULT_CLASS_MIN,
  isDetailedArt,
  MARTIAL_ARTS,
  workedOnLine,
  type ClassEntry,
} from '@/lib/martialArts';
import { flushDirty, localUpsert } from '@/lib/sync';
import { todayIso } from '@/lib/time';
import type { MartialArt, MartialArtsLog } from '@/lib/types';
import { PageShell } from './PageShell';
import { LooseIntField } from './WeightStepper';
import { WorkedOnFields } from './WorkedOnFields';

/** Quick Session → Martial arts: log one or more classes after the fact (task 028). */
export function MartialArtsLogger({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [picked, setPicked] = useState<Partial<Record<MartialArt, ClassEntry>>>({});
  const [date, setDate] = useState(() => todayIso());
  const [busy, setBusy] = useState(false);
  const [logged, setLogged] = useState<MartialArtsLog[] | null>(null);

  const chosen = MARTIAL_ARTS.flatMap(({ id, label }) => {
    const entry = picked[id];
    return entry ? [{ id, label, entry }] : [];
  });
  const futureDate = date > todayIso();
  const needsGi = picked.bjj !== undefined && !picked.bjj.giStyle;

  function toggle(id: MartialArt) {
    setPicked((cur) => ({ ...cur, [id]: cur[id] ? undefined : { durationMin: DEFAULT_CLASS_MIN, notes: '' } }));
  }

  function change(id: MartialArt, patch: Partial<ClassEntry>) {
    setPicked((cur) => {
      const entry = cur[id];
      return entry ? { ...cur, [id]: { ...entry, ...patch } } : cur;
    });
  }

  async function save() {
    setBusy(true);
    try {
      const rows = buildClassRows(date, picked, new Date().toISOString(), () => `martial-${crypto.randomUUID()}`);
      for (const row of rows) await localUpsert('martial_arts_logs', row);
      await flushDirty().catch(() => {});
      setLogged(rows);
    } finally {
      setBusy(false);
    }
  }

  if (logged) {
    return (
      <PageShell className="p-4 space-y-4">
        <div className="rounded-2xl border border-emerald-800/50 bg-emerald-950/30 p-5 space-y-2">
          <h2 className="text-lg font-semibold text-emerald-100">Logged</h2>
          <ul className="text-sm text-zinc-300">
            {logged.map((row) => (
              <li key={row.id}>
                {classTitle(row)} · {row.durationMin} min
                {row.workedOn && <div className="text-xs text-zinc-400 break-words">{workedOnLine(row)}</div>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-zinc-500">Edit or delete classes on the Cardio tab. They don&apos;t count as cardio.</p>
        </div>
        <button type="button" onClick={onDone} className="w-full h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold">
          Done
        </button>
      </PageShell>
    );
  }

  return (
    <PageShell className="p-4 space-y-4">
      <button type="button" onClick={onBack} className="text-sm text-zinc-400 underline underline-offset-2">
        ← Back
      </button>
      <div>
        <h1 className="text-2xl font-semibold text-zinc-100">Martial arts</h1>
        <p className="text-sm text-zinc-500 mt-1">Which classes did you do?</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {MARTIAL_ARTS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={!!picked[id]}
            onClick={() => toggle(id)}
            className={`h-12 rounded-xl border font-medium transition-colors ${
              picked[id] ? 'bg-amber-600 border-amber-500 text-zinc-950' : 'bg-zinc-800 border-zinc-700 text-zinc-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {chosen.map(({ id, label, entry }) => (
        <section key={id} aria-label={label} className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="font-medium">{label}</div>
            <div className="flex items-center gap-2 text-sm text-zinc-500">
              <LooseIntField
                aria-label={`${label} minutes`}
                value={entry.durationMin}
                min={1}
                max={999}
                onCommit={(durationMin) => change(id, { durationMin })}
                className="h-11 w-20 rounded-xl bg-zinc-950 border border-zinc-800 text-center text-zinc-100"
              />
              min
            </div>
          </div>
          {isDetailedArt(id) && (
            <WorkedOnFields art={id} value={entry} onChange={(details) => change(id, details)} />
          )}
          <input
            aria-label={`${label} notes`}
            placeholder="Notes (optional)"
            value={entry.notes}
            onChange={(e) => change(id, { notes: e.target.value })}
            className="w-full h-11 px-3 rounded-xl bg-zinc-950 border border-zinc-800"
          />
        </section>
      ))}

      <label className="flex flex-col gap-1">
        <span className="text-xs text-zinc-500">Date</span>
        <input
          type="date"
          value={date}
          max={todayIso()}
          onChange={(e) => setDate(e.target.value)}
          className="h-11 px-3 rounded-xl bg-zinc-950 border border-zinc-800"
        />
      </label>
      {futureDate && <p className="text-xs text-amber-400">Pick today or an earlier date.</p>}

      {needsGi && <p className="text-xs text-amber-400">Pick Gi or No-Gi to log BJJ.</p>}

      <button
        type="button"
        disabled={busy || chosen.length === 0 || needsGi || !date || futureDate}
        onClick={() => void save()}
        className="w-full h-14 rounded-2xl bg-amber-500 text-zinc-950 font-semibold disabled:opacity-50"
      >
        {chosen.length > 1 ? `Log ${chosen.length} classes` : 'Log class'}
      </button>
    </PageShell>
  );
}

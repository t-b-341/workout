'use client';

import { format } from 'date-fns';
import { useEffect, useState } from 'react';
import { useAllMartialArts } from '@/lib/hooks';
import {
  classTitle,
  classWeek,
  detailsFor,
  isDetailedArt,
  MARTIAL_ARTS,
  martialArtLabel,
  workedOnLine,
  type ClassDetails,
} from '@/lib/martialArts';
import { flushDirty, localDelete, localUpsert } from '@/lib/sync';
import { fmtDate, todayIso, weekRange } from '@/lib/time';
import type { MartialArt, MartialArtsLog } from '@/lib/types';
import { LooseIntField } from './WeightStepper';
import { WorkedOnFields } from './WorkedOnFields';

/** Martial arts classes on the Cardio tab, with their own weekly total. Hidden until the first class. */
export function MartialArtsSection() {
  const rows = useAllMartialArts();
  const [showEarlier, setShowEarlier] = useState(false);
  const [editing, setEditing] = useState<MartialArtsLog | null>(null);
  if (!rows || rows.length === 0) return null;
  const { thisWeek, earlier, summary } = classWeek(rows, format(weekRange().start, 'yyyy-MM-dd'));

  return (
    <section aria-label="Martial arts" className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm uppercase tracking-wider text-zinc-500">Martial arts this week</h2>
        <span className="text-sm text-zinc-300">{summary}</span>
      </div>
      {[...thisWeek, ...(showEarlier ? earlier : [])].map((row) => (
        <div key={row.id} className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium">
              {classTitle(row)} · {row.durationMin} min
            </div>
            <div className="text-xs text-zinc-500 mt-0.5">{fmtDate(row.date)}</div>
            {row.workedOn && <div className="text-xs text-zinc-400 mt-0.5 break-words">{workedOnLine(row)}</div>}
            {row.notes && <div className="text-xs text-zinc-500 mt-0.5 break-words">{row.notes}</div>}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={() => setEditing(row)} className="px-2 py-1 text-zinc-500 hover:text-amber-400">
              <span className="text-xs">Edit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void localDelete('martial_arts_logs', row.id, { undoLabel: `${martialArtLabel(row.discipline)} class` });
              }}
              className="px-2 py-1 text-zinc-500 hover:text-rose-400"
            >
              <span className="text-xs">Delete</span>
            </button>
          </div>
        </div>
      ))}
      {earlier.length > 0 && (
        <button type="button" onClick={() => setShowEarlier((v) => !v)} className="text-zinc-500 underline underline-offset-2">
          <span className="text-xs">{showEarlier ? 'Hide earlier classes' : `Earlier classes (${earlier.length})`}</span>
        </button>
      )}
      {editing && <ClassEditSheet log={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function ClassEditSheet({ log, onClose }: { log: MartialArtsLog; onClose: () => void }) {
  const [discipline, setDiscipline] = useState(log.discipline);
  const [date, setDate] = useState(log.date);
  const [durationMin, setDurationMin] = useState(log.durationMin);
  const [notes, setNotes] = useState(log.notes ?? '');
  const [details, setDetails] = useState<ClassDetails>({ giStyle: log.giStyle, workedOn: log.workedOn });

  /** Techniques belong to one class, so another starts blank and coming back restores the saved ones. */
  function pickDiscipline(next: MartialArt) {
    setDiscipline(next);
    setDetails(next === log.discipline ? { giStyle: log.giStyle, workedOn: log.workedOn } : {});
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function save() {
    await localUpsert('martial_arts_logs', {
      ...log,
      discipline,
      date,
      durationMin,
      notes: notes.trim() || undefined,
      giStyle: undefined,
      workedOn: undefined,
      ...detailsFor(discipline, details),
    });
    onClose();
    await flushDirty().catch(() => {});
  }

  const field = 'h-11 w-full px-3 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-200';
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center p-0 sm:p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-edit-title"
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl p-4 pb-8 space-y-4 max-h-[92dvh] overflow-y-auto"
      >
        <h2 id="class-edit-title" className="text-lg font-semibold text-zinc-100">
          Edit class
        </h2>
        <label className="block text-xs text-zinc-500 space-y-1">
          <span>Class</span>
          <select value={discipline} onChange={(e) => pickDiscipline(e.target.value as MartialArt)} className={field}>
            {MARTIAL_ARTS.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {isDetailedArt(discipline) && (
          <WorkedOnFields
            art={discipline}
            value={details}
            onChange={(patch) => setDetails((cur) => ({ ...cur, ...patch }))}
          />
        )}
        <label className="block text-xs text-zinc-500 space-y-1">
          <span>Duration (min)</span>
          <LooseIntField value={durationMin} min={1} max={999} onCommit={setDurationMin} className={field} />
        </label>
        <label className="block text-xs text-zinc-500 space-y-1">
          <span>Date</span>
          <input type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} className={field} />
        </label>
        <label className="block text-xs text-zinc-500 space-y-1">
          <span>Notes (optional)</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className={field} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-11 px-4 rounded-lg bg-zinc-800 text-zinc-300">
            Cancel
          </button>
          <button
            type="button"
            disabled={!date || date > todayIso()}
            onClick={() => void save()}
            className="h-11 px-4 rounded-lg bg-amber-500 text-zinc-950 font-medium disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

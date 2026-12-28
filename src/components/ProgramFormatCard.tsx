'use client';

import { useState } from 'react';
import { useAllSessions } from '@/lib/hooks';
import {
  WORKOUT_IDS,
  formatOn,
  rotationLetter,
  rotationState,
  visibleRotation,
  type DaySlot,
  type FormatChange,
  type ProgramFormat,
  type WorkoutId,
} from '@/lib/programFormat';
import { updateProgramFormat, useFormatChanges } from '@/lib/programFormatStore';
import { daysBetweenIso, fmtDate, todayIso } from '@/lib/time';
import { useDisabledTemplateIds } from '@/lib/todayPrefs';
import type { SessionLog } from '@/lib/types';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SMALL_BUTTON =
  'h-10 rounded-lg border border-zinc-700 bg-zinc-800 text-sm text-zinc-300 disabled:opacity-30';

type Change = (f: ProgramFormat) => ProgramFormat;

/** Choose how training is organized: weekdays, an A/B/C loop, or upper/lower + cardio (task 024). */
export function ProgramFormatCard() {
  const changes = useFormatChanges();
  const sessions = useAllSessions();
  const hidden = useDisabledTemplateIds();
  const [editing, setEditing] = useState(false);
  // Shown at once: Safari can miss the live update during the first sync.
  const [tapped, setTapped] = useState<ProgramFormat | null>(null);
  const [changesSeen, setChangesSeen] = useState<FormatChange[] | undefined>(changes);
  if (changes !== changesSeen) {
    setChangesSeen(changes);
    setTapped(null);
  }

  if (!changes || !sessions) return null;
  const format = tapped ?? formatOn(changes, todayIso());

  function apply(change: Change) {
    setTapped(change(format));
    void updateProgramFormat(change);
  }

  function choose(id: ProgramFormat['format']) {
    setEditing(false);
    apply((f) => ({ ...f, format: id }));
  }

  const options: { id: ProgramFormat['format']; title: string; detail: string }[] = [
    { id: 'standard', title: 'Standard week', detail: 'Each workout has its own day' },
    {
      id: 'rotation',
      title: 'A/B/C rotation',
      detail:
        format.format === 'rotation'
          ? rotationSummary(visibleRotation(format.rotation, hidden), sessions)
          : 'Do the next workout whenever you train',
    },
    { id: 'cardioWeek', title: 'Upper/lower + cardio', detail: weekSummary(format.week) },
  ];

  return (
    <section aria-label="Current format" className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
      <h2 className="text-xs uppercase tracking-wide text-zinc-500 font-medium">Current format</h2>
      <div className="space-y-2">
        {options.map(({ id, title, detail }) => (
          <label
            key={id}
            className={`flex items-center gap-3 min-h-14 rounded-xl border px-3 py-2 cursor-pointer ${
              format.format === id ? 'border-amber-500/50 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950'
            }`}
          >
            <input
              type="radio"
              name="program-format"
              checked={format.format === id}
              onChange={() => choose(id)}
              className="h-5 w-5 shrink-0 accent-amber-500"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-zinc-100">{title}</span>
              <span className="block text-xs text-zinc-500">{detail}</span>
            </span>
          </label>
        ))}
      </div>
      {format.format !== 'standard' && (
        <button
          type="button"
          aria-expanded={editing}
          onClick={() => setEditing((v) => !v)}
          className={`${SMALL_BUTTON} px-4`}
        >
          {editing ? 'Done' : format.format === 'rotation' ? 'Edit order' : 'Edit days'}
        </button>
      )}
      {editing && format.format === 'rotation' && <LoopEditor loop={format.rotation} hidden={hidden} apply={apply} />}
      {editing && format.format === 'cardioWeek' && <WeekEditor week={format.week} apply={apply} />}
    </section>
  );
}

function rotationSummary(loop: WorkoutId[], sessions: SessionLog[]): string {
  const { next, last } = rotationState(loop, sessions);
  const label = (id: WorkoutId) => rotationLetter(loop.indexOf(id));
  const nextText = `Next: ${label(next)} (${next})`;
  if (!last) return nextText;
  const recent = daysBetweenIso(last.date, todayIso()) < 7;
  return `${nextText} · last: ${label(last.templateId)}, ${fmtDate(last.date, recent ? 'EEE' : 'MMM d')}`;
}

function weekSummary(week: DaySlot[]): string {
  const cardio = week.filter((s) => s === 'cardio').length;
  const lifting = week.filter((s) => s !== 'cardio' && s !== 'rest').length;
  const days = (n: number, kind: string) => `${n} ${kind} ${n === 1 ? 'day' : 'days'}`;
  return `${days(lifting, 'lifting')}, ${days(cardio, 'cardio')}`;
}

function moved(loop: WorkoutId[], id: WorkoutId, delta: -1 | 1): WorkoutId[] {
  const from = loop.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= loop.length) return loop;
  const next = [...loop];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

function LoopEditor({
  loop,
  hidden,
  apply,
}: {
  loop: WorkoutId[];
  hidden: readonly string[];
  apply: (change: Change) => void;
}) {
  const setLoop = (change: (loop: WorkoutId[]) => WorkoutId[]) =>
    apply((f) => ({ ...f, rotation: change(f.rotation) }));
  const visible = visibleRotation(loop, hidden);
  const outside = WORKOUT_IDS.filter((id) => !loop.includes(id));

  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {loop.map((id, i) => (
          <li key={id} className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
            <span className="min-w-0 flex-1 text-sm text-zinc-200">
              {visible.includes(id) ? `${rotationLetter(visible.indexOf(id))} · ${id}` : `${id} · hidden in Settings`}
            </span>
            <button
              type="button"
              aria-label={`Move ${id} up`}
              disabled={i === 0}
              onClick={() => setLoop((l) => moved(l, id, -1))}
              className={`${SMALL_BUTTON} w-10`}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={`Move ${id} down`}
              disabled={i === loop.length - 1}
              onClick={() => setLoop((l) => moved(l, id, 1))}
              className={`${SMALL_BUTTON} w-10`}
            >
              ↓
            </button>
            <button
              type="button"
              aria-label={`Remove ${id}`}
              disabled={loop.length === 1}
              onClick={() => setLoop((l) => (l.length > 1 ? l.filter((x) => x !== id) : l))}
              className={`${SMALL_BUTTON} px-3`}
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
      {outside.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {outside.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setLoop((l) => (l.includes(id) ? l : [...l, id]))}
              className={`${SMALL_BUTTON} px-3`}
            >
              Add {id}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function WeekEditor({ week, apply }: { week: DaySlot[]; apply: (change: Change) => void }) {
  return (
    <div className="space-y-2">
      {DAY_NAMES.map((day, i) => (
        <label key={day} className="flex items-center justify-between gap-3 text-sm text-zinc-300">
          {day}
          <select
            value={week[i]}
            onChange={(e) => {
              const slot = e.target.value as DaySlot;
              apply((f) => ({ ...f, week: f.week.map((s, j) => (j === i ? slot : s)) }));
            }}
            className="h-11 w-36 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-sm"
          >
            {WORKOUT_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
            <option value="cardio">Cardio</option>
            <option value="rest">Rest</option>
          </select>
        </label>
      ))}
    </div>
  );
}

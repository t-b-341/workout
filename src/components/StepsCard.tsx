'use client';

import { useState } from 'react';
import { MAX_STEPS, parseSteps, saveSteps, stepsAverage7d, useStepsLogs } from '@/lib/steps';
import { todayIso } from '@/lib/time';

/** A day's step total, typed in from the phone or watch. Not cardio minutes. */
export function StepsCard() {
  const logs = useStepsLogs();
  const today = todayIso();
  const [date, setDate] = useState(today);
  if (!logs) return null;

  const saved = logs.find((l) => l.date === date)?.steps ?? null;
  const average = stepsAverage7d(logs, today);

  return (
    <section aria-label="Steps" className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-medium">Steps</h2>
        <span className="text-xs text-zinc-400" data-testid="steps-average">
          {average
            ? `7-day average ${average.avg.toLocaleString('en-US')} · ${average.count} ${average.count === 1 ? 'day' : 'days'} logged`
            : 'Nothing logged in the last 7 days'}
        </span>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-zinc-500">Day</span>
        <input
          type="date"
          value={date}
          max={today}
          onChange={(e) => setDate(e.target.value)}
          className="h-11 px-3 rounded-xl bg-zinc-950 border border-zinc-800"
        />
      </label>
      {/* Keyed on the day and its saved total, so picking a day or a change from another device refills the field. */}
      <StepsField key={`${date}:${saved}`} date={date} saved={saved} valid={!!date && date <= today} />
    </section>
  );
}

function StepsField({ date, saved, valid }: { date: string; saved: number | null; valid: boolean }) {
  const [text, setText] = useState(saved == null ? '' : saved.toLocaleString('en-US'));
  const steps = parseSteps(text);
  const unchanged = saved != null && steps === saved;

  return (
    <div className="space-y-2">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-zinc-500">Total steps</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="From your phone or watch"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-11 px-3 rounded-xl bg-zinc-950 border border-zinc-800"
        />
      </label>
      {text.trim() !== '' && steps == null && (
        <p className="text-xs text-amber-400">Enter a whole number up to {MAX_STEPS.toLocaleString('en-US')}.</p>
      )}
      {!valid && <p className="text-xs text-amber-400">Pick today or an earlier day.</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!valid || steps == null || unchanged}
          onClick={() => {
            if (steps != null) void saveSteps(date, steps);
          }}
          className="h-11 flex-1 rounded-xl bg-emerald-600 font-medium disabled:opacity-50"
        >
          {unchanged ? 'Saved' : 'Save steps'}
        </button>
        {saved != null && (
          <button type="button" onClick={() => void saveSteps(date, null)} className="h-11 px-4 rounded-xl bg-zinc-800 text-zinc-300">
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

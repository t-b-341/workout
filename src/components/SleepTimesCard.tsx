'use client';

import { useState } from 'react';
import {
  parseSleepTimesForm,
  saveSleepTimes,
  sleepTimesSummary,
  sleepTimesToForm,
  useSleepTimesForDate,
  type SleepTimesForm,
  type SleepTimesPayload,
} from '@/lib/sleepTimes';
import { CollapsibleCard } from './CollapsibleCard';

/** Last night's sleep time (estimate) and wake time, saved under the wake-up day. */
export function SleepTimesRow({ date }: { date: string }) {
  const saved = useSleepTimesForDate(date);
  return (
    <CollapsibleCard sectionId="sleep-times" title="Sleep last night" summary={saved ? sleepTimesSummary(date, saved) : '…'}>
      {/* Keyed on the saved times, so Clear or a change from another device refills the form. */}
      {saved && <SleepTimesCard key={`${date}:${saved.sleepMin}:${saved.wakeMin}`} date={date} saved={saved} />}
    </CollapsibleCard>
  );
}

function SleepTimesCard({ date, saved }: { date: string; saved: SleepTimesPayload }) {
  const [form, setForm] = useState<SleepTimesForm>(() => sleepTimesToForm(saved));
  const set = (patch: Partial<SleepTimesForm>) => setForm((cur) => ({ ...cur, ...patch }));

  const parsed = parseSleepTimesForm(form);
  const error = 'error' in parsed ? parsed.error : null;
  const hasSaved = saved.sleepMin !== null || saved.wakeMin !== null;
  const unchanged = !('error' in parsed) && parsed.sleepMin === saved.sleepMin && parsed.wakeMin === saved.wakeMin;

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-4">
      <div role="group" aria-label="Sleep time" className="space-y-2">
        <div className="text-sm font-medium">Sleep time (estimate)</div>
        <ClockInputs
          name="Sleep"
          hour={form.sleepHour}
          minute={form.sleepMinute}
          onHour={(sleepHour) => set({ sleepHour })}
          onMinute={(sleepMinute) => set({ sleepMinute })}
        />
        <div className="grid grid-cols-2 gap-2">
          {([
            ['previous', 'Previous day · PM'],
            ['same', 'Same day · AM'],
          ] as const).map(([day, label]) => (
            <button
              key={day}
              type="button"
              aria-pressed={form.sleepDay === day}
              onClick={() => set({ sleepDay: day })}
              className={`h-11 rounded-lg border font-medium transition-colors ${
                form.sleepDay === day
                  ? 'bg-amber-600 border-amber-500 text-zinc-950'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              <span className="whitespace-nowrap text-xs">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div role="group" aria-label="Wake time" className="space-y-2">
        <div className="text-sm font-medium">Wake time</div>
        <ClockInputs
          name="Wake"
          hour={form.wakeHour}
          minute={form.wakeMinute}
          onHour={(wakeHour) => set({ wakeHour })}
          onMinute={(wakeMinute) => set({ wakeMinute })}
          suffix="AM"
        />
      </div>

      <p aria-live="polite" data-testid="sleep-times-preview" className={`text-xs ${error ? 'text-amber-400' : 'text-zinc-400'}`}>
        {'error' in parsed ? parsed.error : sleepTimesSummary(date, parsed)}
      </p>

      <div className="flex gap-2">
        <button
          type="button"
          disabled={!!error || unchanged}
          onClick={() => {
            if (!('error' in parsed)) void saveSleepTimes(date, parsed);
          }}
          className="h-11 flex-1 rounded-lg bg-amber-500 text-sm font-semibold text-zinc-950 disabled:opacity-50"
        >
          {hasSaved && unchanged ? 'Saved' : 'Save'}
        </button>
        {hasSaved && (
          <button
            type="button"
            onClick={() => void saveSleepTimes(date, { sleepMin: null, wakeMin: null })}
            className="h-11 rounded-lg bg-zinc-800 px-4 text-sm text-zinc-300"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function ClockInputs({
  name,
  hour,
  minute,
  onHour,
  onMinute,
  suffix,
}: {
  name: string;
  hour: string;
  minute: string;
  onHour: (v: string) => void;
  onMinute: (v: string) => void;
  suffix?: string;
}) {
  const field = (label: string, placeholder: string, value: string, onChange: (v: string) => void) => (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={2}
      aria-label={`${name} ${label}`}
      placeholder={placeholder}
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      className="h-12 w-16 rounded-lg border border-zinc-800 bg-zinc-950 text-center text-lg text-zinc-100 placeholder:text-zinc-600"
    />
  );
  return (
    <div className="flex items-center gap-2">
      {field('hour', '12', hour, onHour)}
      <span className="text-zinc-500">:</span>
      {field('minute', '00', minute, onMinute)}
      {suffix && <span className="text-sm text-zinc-400">{suffix}</span>}
    </div>
  );
}

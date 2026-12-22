'use client';

import { useState } from 'react';
import { recommendMode, type ReadinessRecommendation } from '@/lib/recommendMode';
import { ensureSessionPersisted, localUpsert, persistSessionUpdate } from '@/lib/sync';
import { isoWeekStringFromIsoDate } from '@/lib/time';
import { useThisWeekBodyweight } from '@/lib/hooks';
import type { ReadinessLog, SessionLog } from '@/lib/types';
import { CbtThoughtRecordSheet } from './CbtThoughtRecordSheet';

export type { ReadinessRecommendation } from '@/lib/recommendMode';
export { recommendMode } from '@/lib/recommendMode';

export function ReadinessForm({
  session,
  onComplete,
  promptBodyweight,
}: {
  session: SessionLog;
  onComplete: () => void;
  promptBodyweight: boolean;
}) {
  const [sleep, setSleep] = useState<number>(8);
  const [sleepInterruptions, setSleepInterruptions] = useState<number>(0);
  const [napDuration, setNapDuration] = useState<number>(0);
  const [napTiming, setNapTiming] = useState<'early' | 'late'>('early');
  const [schoolLoad, setSchoolLoad] = useState<0 | 1 | 2 | 3>(0);
  const [soreness, setSoreness] = useState<number>(2);
  const [motivation, setMotivation] = useState<number>(3);
  const existingBw = useThisWeekBodyweight();
  const [bw, setBw] = useState<number>(245);
  const [hrvRmssd, setHrvRmssd] = useState<number>(45);
  const [hrvSkipped, setHrvSkipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recommended, setRecommended] = useState<ReadinessRecommendation | null>(null);
  const [showCbt, setShowCbt] = useState(false);

  const showBwInput = promptBodyweight && !existingBw;

  async function submit(applyMode: boolean) {
    setBusy(true);
    try {
      const rec = recommendMode(sleep, soreness, motivation, {
        hrvRmssd: hrvSkipped ? undefined : hrvRmssd,
        hrvSkipped,
        schoolLoad,
      });
      const row: ReadinessLog = {
        id: `readiness-${session.id}`,
        sessionLogId: session.id,
        date: session.date,
        sleepHours: sleep,
        sleepInterruptions,
        napDurationMin: napDuration > 0 ? napDuration : undefined,
        napTiming: napDuration > 0 ? napTiming : undefined,
        schoolLoad: schoolLoad > 0 ? schoolLoad : undefined,
        soreness,
        motivation,
        hrvSkipped,
        bodyweight: showBwInput ? bw : undefined,
        createdAt: new Date().toISOString(),
      };
      if (!hrvSkipped) {
        row.hrvRmssd = hrvRmssd;
        row.hrvMeasuredMin = 5;
      }
      if (napDuration <= 0) {
        delete row.napDurationMin;
        delete row.napTiming;
      }

      const completedAt = new Date().toISOString();
      const patch: Partial<SessionLog> = { readinessCompletedAt: completedAt };
      if (applyMode && rec.mode !== session.mode) {
        patch.mode = rec.mode;
      }
      await persistSessionUpdate(session, patch);
      await localUpsert('readiness_logs', row);

      if (showBwInput) {
        await localUpsert('bodyweight_logs', {
          id: `bw-${session.date}`,
          date: session.date,
          isoWeek: isoWeekStringFromIsoDate(session.date),
          bodyweight: bw,
        });
      }
      onComplete();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-4">
      <div>
        <div className="text-sm uppercase tracking-wider text-zinc-500">Readiness check</div>
        <div className="text-lg font-medium mt-0.5">How are you walking in?</div>
      </div>

      <ReadinessSlider
        label="Sleep last night"
        unit="hrs"
        value={sleep}
        min={3}
        max={10}
        step={0.5}
        onChange={setSleep}
      />
      <ReadinessCounter
        label="Sleep interruptions"
        value={sleepInterruptions}
        onChange={setSleepInterruptions}
        helper="Count awakenings/interruptions overnight."
      />
      <div className="space-y-2">
        <div className="text-sm text-zinc-300">Nap yesterday?</div>
        <div className="flex flex-wrap gap-2">
          {[0, 20, 30, 60, 90].map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => setNapDuration(min)}
              className={`h-9 px-3 rounded-lg text-xs font-medium border transition-colors ${
                napDuration === min
                  ? 'bg-amber-600 border-amber-500 text-zinc-950'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              {min === 0 ? 'None' : `${min} min`}
            </button>
          ))}
        </div>
        {napDuration > 0 && (
          <div className="flex gap-2">
            {(['early', 'late'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setNapTiming(t)}
                className={`h-8 px-3 rounded-lg text-xs border transition-colors ${
                  napTiming === t
                    ? 'bg-zinc-600 border-zinc-500 text-zinc-100'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400'
                }`}
              >
                {t === 'early' ? 'Before 3pm' : '3pm or later'}
              </button>
            ))}
            <span className="text-[11px] text-zinc-500 self-center">
              {napTiming === 'late'
                ? "Late naps may affect tonight's sleep"
                : 'Good timing for recovery'}
            </span>
          </div>
        )}
      </div>
      <div className="space-y-2">
        <div className="text-sm text-zinc-300">School load today?</div>
        <div className="flex gap-2">
          {([
            [0, 'None'],
            [1, 'Light'],
            [2, 'Moderate'],
            [3, 'Heavy'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSchoolLoad(val)}
              className={`flex-1 h-9 rounded-lg text-xs font-medium border transition-colors ${
                schoolLoad === val
                  ? 'bg-amber-600 border-amber-500 text-zinc-950'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ReadinessScale label="Soreness" value={soreness} onChange={setSoreness} lowLabel="None" highLabel="Severe" />
      <ReadinessScale label="Motivation" value={motivation} onChange={setMotivation} lowLabel="Dead" highLabel="Fired up" />
      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm text-zinc-300">Morning HRV (5 min)</div>
          <button
            type="button"
            onClick={() => setHrvSkipped((v) => !v)}
            className={`text-xs px-2 py-1 rounded-md ${
              hrvSkipped ? 'bg-zinc-700 text-zinc-200' : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {hrvSkipped ? 'HRV skipped' : 'Skip HRV'}
          </button>
        </div>
        {!hrvSkipped ? (
          <label className="flex items-center justify-between gap-3 text-xs text-zinc-500">
            RMSSD
            <input
              type="number"
              inputMode="decimal"
              min={1}
              step={0.1}
              value={hrvRmssd}
              onChange={(e) => setHrvRmssd(parseFloat(e.target.value || '0'))}
              className="h-10 w-24 rounded-lg bg-zinc-900 border border-zinc-800 px-2 text-center text-sm text-zinc-200"
            />
          </label>
        ) : (
          <div className="text-xs text-zinc-500">Skipped today; recovery score will use other readiness signals.</div>
        )}
      </div>

      <p className="text-xs text-amber-500/90">
        Your answers (including Skip HRV) are saved when you finish below — use{' '}
        <span className="font-medium text-zinc-300">Save check-in</span> or Preview → Accept / Keep mode.
      </p>

      <p className="text-xs text-zinc-500">
        Meditation / mindfulness is logged on Today and Recovery — multiple timed entries per day.
      </p>

      <button
        type="button"
        onClick={() => setShowCbt(true)}
        className="text-xs text-zinc-500 hover:text-amber-400"
      >
        Log a thought record →
      </button>

      {showBwInput && (
        <div className="border-t border-zinc-800 pt-3">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm text-zinc-400">Weekly bodyweight</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={bw}
                onChange={(e) => setBw(parseFloat(e.target.value || '0'))}
                className="h-11 w-24 rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-center"
              />
              <span className="text-zinc-500 text-sm">lb</span>
            </div>
          </label>
        </div>
      )}

      {!recommended ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => void submit(false)}
            disabled={busy}
            className="flex-1 h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold disabled:opacity-50"
          >
            Save check-in
          </button>
          <button
            type="button"
            onClick={() =>
              setRecommended(
                recommendMode(sleep, soreness, motivation, {
                  hrvRmssd: hrvSkipped ? undefined : hrvRmssd,
                  hrvSkipped,
                  schoolLoad,
                }),
              )}
            className="flex-1 h-12 rounded-xl bg-zinc-800 font-medium"
          >
            Preview recommendation
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-zinc-500">Suggested mode</div>
            <div className={`text-lg font-medium ${
              recommended.mode === 'standard' ? 'text-emerald-400'
              : recommended.mode === 'light' ? 'text-amber-400'
              : 'text-rose-400'
            }`}>{recommended.mode === 'standard' ? 'Standard' : recommended.mode === 'light' ? 'Light day' : 'Skip — recover'}</div>
            <div className="text-xs text-zinc-500 mt-1">{recommended.reason}</div>
            {recommended.note && (
              <div className="text-xs text-sky-400/90 mt-1">{recommended.note}</div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => submit(true)}
              disabled={busy}
              className="flex-1 h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold disabled:opacity-50"
            >Accept &amp; start</button>
            <button
              type="button"
              onClick={() => submit(false)}
              disabled={busy}
              className="flex-1 h-12 rounded-xl bg-zinc-800 disabled:opacity-50"
            >Keep current mode</button>
          </div>
        </div>
      )}

      {showCbt && (
        <CbtThoughtRecordSheet
          date={session.date}
          onClose={() => setShowCbt(false)}
        />
      )}
    </div>
  );
}

export function ReadinessSlider({
  label, unit, value, min, max, step, onChange,
}: {
  label: string; unit: string; value: number; min: number; max: number; step: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-sm text-zinc-400">{label}</span>
        <span className="font-mono text-zinc-200">{value} <span className="text-xs text-zinc-500">{unit}</span></span>
      </div>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-amber-500"
      />
    </div>
  );
}

export function ReadinessEditForm({
  readiness,
  session,
  onDone,
}: {
  readiness: ReadinessLog;
  session: SessionLog;
  onDone: () => void;
}) {
  const [sleep, setSleep] = useState(readiness.sleepHours);
  const [sleepInterruptions, setSleepInterruptions] = useState(readiness.sleepInterruptions ?? 0);
  const [napDuration, setNapDuration] = useState(readiness.napDurationMin ?? 0);
  const [napTiming, setNapTiming] = useState<'early' | 'late'>(readiness.napTiming ?? 'early');
  const [schoolLoad, setSchoolLoad] = useState<0 | 1 | 2 | 3>(readiness.schoolLoad ?? 0);
  const [soreness, setSoreness] = useState(readiness.soreness);
  const [motivation, setMotivation] = useState(readiness.motivation);
  const hadBw = readiness.bodyweight != null;
  const [bw, setBw] = useState(readiness.bodyweight ?? 0);
  const [hrvRmssd, setHrvRmssd] = useState(readiness.hrvRmssd ?? 45);
  const [hrvSkipped, setHrvSkipped] = useState(Boolean(readiness.hrvSkipped));
  const [busy, setBusy] = useState(false);

  async function persist(applyMode: boolean) {
    setBusy(true);
    try {
      const rec = recommendMode(sleep, soreness, motivation, {
        hrvRmssd: hrvSkipped ? undefined : hrvRmssd,
        hrvSkipped,
        schoolLoad,
      });
      const row: ReadinessLog = {
        ...readiness,
        sleepHours: sleep,
        sleepInterruptions,
        napDurationMin: napDuration > 0 ? napDuration : undefined,
        napTiming: napDuration > 0 ? napTiming : undefined,
        schoolLoad: schoolLoad > 0 ? schoolLoad : undefined,
        soreness,
        motivation,
        hrvSkipped,
        bodyweight: hadBw ? bw : undefined,
      };
      if (hrvSkipped) {
        delete row.hrvRmssd;
        delete row.hrvMeasuredMin;
      } else {
        row.hrvRmssd = hrvRmssd;
        row.hrvMeasuredMin = 5;
      }
      if (napDuration <= 0) {
        delete row.napDurationMin;
        delete row.napTiming;
      }
      if (applyMode && rec.mode !== session.mode) {
        await persistSessionUpdate(session, { mode: rec.mode });
      } else {
        await ensureSessionPersisted(session);
      }
      await localUpsert('readiness_logs', row);
      if (hadBw) {
        await localUpsert('bodyweight_logs', {
          id: `bw-${session.date}`,
          date: session.date,
          isoWeek: isoWeekStringFromIsoDate(session.date),
          bodyweight: bw,
        });
      }
      onDone();
    } finally {
      setBusy(false);
    }
  }

  const preview = recommendMode(sleep, soreness, motivation, {
    hrvRmssd: hrvSkipped ? undefined : hrvRmssd,
    hrvSkipped,
    schoolLoad,
  });

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm uppercase tracking-wider text-zinc-500">Readiness</div>
          <div className="text-lg font-medium mt-0.5">Edit check-in</div>
        </div>
        <button
          type="button"
          onClick={() => onDone()}
          disabled={busy}
          className="text-sm text-zinc-500 hover:text-zinc-300 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>

      <ReadinessSlider
        label="Sleep last night"
        unit="hrs"
        value={sleep}
        min={3}
        max={10}
        step={0.5}
        onChange={setSleep}
      />
      <ReadinessCounter
        label="Sleep interruptions"
        value={sleepInterruptions}
        onChange={setSleepInterruptions}
        helper="Count awakenings/interruptions overnight."
      />
      <div className="space-y-2">
        <div className="text-sm text-zinc-300">Nap yesterday?</div>
        <div className="flex flex-wrap gap-2">
          {[0, 20, 30, 60, 90].map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => setNapDuration(min)}
              className={`h-9 px-3 rounded-lg text-xs font-medium border transition-colors ${
                napDuration === min
                  ? 'bg-amber-600 border-amber-500 text-zinc-950'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              {min === 0 ? 'None' : `${min} min`}
            </button>
          ))}
        </div>
        {napDuration > 0 && (
          <div className="flex gap-2">
            {(['early', 'late'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setNapTiming(t)}
                className={`h-8 px-3 rounded-lg text-xs border transition-colors ${
                  napTiming === t
                    ? 'bg-zinc-600 border-zinc-500 text-zinc-100'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400'
                }`}
              >
                {t === 'early' ? 'Before 3pm' : '3pm or later'}
              </button>
            ))}
            <span className="text-[11px] text-zinc-500 self-center">
              {napTiming === 'late'
                ? "Late naps may affect tonight's sleep"
                : 'Good timing for recovery'}
            </span>
          </div>
        )}
      </div>
      <div className="space-y-2">
        <div className="text-sm text-zinc-300">School load today?</div>
        <div className="flex gap-2">
          {([
            [0, 'None'],
            [1, 'Light'],
            [2, 'Moderate'],
            [3, 'Heavy'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSchoolLoad(val)}
              className={`flex-1 h-9 rounded-lg text-xs font-medium border transition-colors ${
                schoolLoad === val
                  ? 'bg-amber-600 border-amber-500 text-zinc-950'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ReadinessScale label="Soreness" value={soreness} onChange={setSoreness} lowLabel="None" highLabel="Severe" />
      <ReadinessScale label="Motivation" value={motivation} onChange={setMotivation} lowLabel="Dead" highLabel="Fired up" />
      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm text-zinc-300">Morning HRV (5 min)</div>
          <button
            type="button"
            onClick={() => setHrvSkipped((v) => !v)}
            className={`text-xs px-2 py-1 rounded-md ${
              hrvSkipped ? 'bg-zinc-700 text-zinc-200' : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {hrvSkipped ? 'HRV skipped' : 'Skip HRV'}
          </button>
        </div>
        {!hrvSkipped ? (
          <label className="flex items-center justify-between gap-3 text-xs text-zinc-500">
            RMSSD
            <input
              type="number"
              inputMode="decimal"
              min={1}
              step={0.1}
              value={hrvRmssd}
              onChange={(e) => setHrvRmssd(parseFloat(e.target.value || '0'))}
              className="h-10 w-24 rounded-lg bg-zinc-900 border border-zinc-800 px-2 text-center text-sm text-zinc-200"
            />
          </label>
        ) : (
          <div className="text-xs text-zinc-500">Skipped today; recovery score will use other readiness signals.</div>
        )}
      </div>

      <p className="text-xs text-zinc-500">
        Meditation / mindfulness — use Today or Recovery to log timed entries.
      </p>

      {hadBw && (
        <div className="border-t border-zinc-800 pt-3">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm text-zinc-400">Bodyweight (with check-in)</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={bw}
                onChange={(e) => setBw(parseFloat(e.target.value || '0'))}
                className="h-11 w-24 rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-center"
              />
              <span className="text-zinc-500 text-sm">lb</span>
            </div>
          </label>
        </div>
      )}

      <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-2">
        <div className="text-xs uppercase tracking-wider text-zinc-500">Suggested mode from these values</div>
        <div
          className={`text-sm font-medium ${
            preview.mode === 'standard'
              ? 'text-emerald-400'
              : preview.mode === 'light'
                ? 'text-amber-400'
                : 'text-rose-400'
          }`}
        >
          {preview.mode === 'standard' ? 'Standard' : preview.mode === 'light' ? 'Light day' : 'Skip — recover'}
        </div>
        <div className="text-xs text-zinc-500">{preview.reason}</div>
        {preview.note && <div className="text-xs text-sky-400/90 mt-1">{preview.note}</div>}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => persist(false)}
          disabled={busy}
          className="flex-1 h-12 rounded-xl bg-zinc-800 font-medium disabled:opacity-50"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => persist(true)}
          disabled={busy}
          className="flex-1 h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold disabled:opacity-50"
        >
          Save &amp; apply mode
        </button>
      </div>
    </div>
  );
}

export function ReadinessScale({
  label, value, onChange, lowLabel, highLabel,
}: {
  label: string; value: number; onChange: (n: number) => void;
  lowLabel: string; highLabel: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-sm text-zinc-400">{label}</span>
        <span className="text-xs text-zinc-500">{lowLabel} → {highLabel}</span>
      </div>
      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`h-12 rounded-lg text-sm font-medium ${
              value === n ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
            }`}
          >{n}</button>
        ))}
      </div>
    </div>
  );
}

export function ReadinessCounter({
  label,
  value,
  onChange,
  helper,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  helper?: string;
}) {
  const v = Number.isFinite(value) ? value : 0;
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-zinc-300">{label}</span>
        <span className="font-mono text-zinc-200">{v}</span>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className="h-10 px-3 rounded-lg bg-zinc-800 text-sm"
          onClick={() => onChange(Math.max(0, v - 1))}
        >
          -1
        </button>
        <button
          type="button"
          className="h-10 px-3 rounded-lg bg-zinc-800 text-sm"
          onClick={() => onChange(v + 1)}
        >
          +1
        </button>
        <button
          type="button"
          className="h-10 px-3 rounded-lg bg-zinc-800 text-sm"
          onClick={() => onChange(0)}
        >
          Reset
        </button>
      </div>
      {helper && <p className="text-xs text-zinc-500">{helper}</p>}
    </div>
  );
}

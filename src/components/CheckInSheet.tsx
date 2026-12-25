'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import {
  CHECKIN_TAGS,
  buildCheckinRow,
  buildTrainReadiness,
  latestSchoolLoadToday,
  latestSleepToday,
  questionsNeeded,
  shouldOfferSupport,
  type Scale5,
} from '@/lib/checkinFlow';
import { getDb } from '@/lib/db';
import { useReadinessForSession } from '@/lib/hooks';
import { INJURY_SITE_GROUPS } from '@/lib/injurySites';
import type { ReadinessRecommendation } from '@/lib/recommendMode';
import { flushDirty, localUpsert, persistSessionUpdate } from '@/lib/sync';
import { todayIso } from '@/lib/time';
import type { ReadinessLog, SessionLog } from '@/lib/types';
import { CbtThoughtRecordSheet } from './CbtThoughtRecordSheet';
import { OverwhelmProtocol } from './OverwhelmProtocol';
import { ReadinessCounter, ReadinessScale, ReadinessSlider } from './ReadinessForm';

type Props =
  | { mode: 'checkin'; onClose: () => void }
  | {
      mode: 'train';
      session: SessionLog;
      onClose: () => void;
      /** Called after Accept or Skip check saved `readinessCompletedAt` (before the live query catches up). */
      onReadinessDone?: () => void;
    };

type Step =
  | { kind: 'form' }
  | { kind: 'support'; stressLogId: string }
  | { kind: 'cbt'; stressLogId: string }
  | { kind: 'overwhelm' }
  | { kind: 'recommend'; recommendation: ReadinessRecommendation; readiness: ReadinessLog };

function newStressId(date: string): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? `stress-${date}-${crypto.randomUUID()}`
    : `stress-${date}-${Date.now()}`;
}

const MODE_LABEL: Record<ReadinessRecommendation['mode'], string> = {
  standard: 'Standard',
  light: 'Light day',
  skip: 'Skip — recover',
};

/**
 * Check in / Train sheet (task 006). Asks only the tiers `questionsNeeded()` returns.
 * Check in: saves a stress_logs row, then offers support if mood ≤ 2 or stress ≥ 4.
 * Train: saves the check-in row (if Core was asked) + readiness, shows the mode, starts the session.
 */
export function CheckInSheet(props: Props) {
  const { mode, onClose } = props;
  const today = todayIso();
  // [] when none logged; undefined only while loading (unlike useStressForDate).
  const todays = useLiveQuery(() => getDb().stress_logs.where('date').equals(today).toArray(), [today]);
  // HRV / nap may already be logged on Daily Check-In; keep them and use HRV in the recommendation.
  const existingReadiness = useReadinessForSession(props.mode === 'train' ? props.session.id : undefined);

  const [step, setStep] = useState<Step>({ kind: 'form' });
  const [busy, setBusy] = useState(false);
  const [tiersAt] = useState(() => new Date());

  const [mood, setMood] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [focus, setFocus] = useState(0);
  const [irritability, setIrritability] = useState(0);
  const [stress, setStress] = useState(0);
  const [schoolLoad, setSchoolLoad] = useState<0 | 1 | 2 | 3 | null>(null);
  const [kidsDay, setKidsDay] = useState<boolean | null>(null);
  const [sleep, setSleep] = useState(7.5);
  const [showSleepMore, setShowSleepMore] = useState(false);
  const [sleepInterruptions, setSleepInterruptions] = useState(0);
  const [napDuration, setNapDuration] = useState(0);
  const [napTiming, setNapTiming] = useState<'early' | 'late'>('early');
  const [soreness, setSoreness] = useState(0);
  const [motivation, setMotivation] = useState(0);
  const [pain, setPain] = useState<boolean | null>(null);
  const [painSite, setPainSite] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (step.kind === 'cbt') {
    return <CbtThoughtRecordSheet date={today} stressLogId={step.stressLogId} onClose={onClose} />;
  }
  if (step.kind === 'overwhelm') {
    return <OverwhelmProtocol onClose={onClose} />;
  }

  const tiers = todays ? questionsNeeded({ now: tiersAt, mode, todaysCheckins: todays }) : null;
  const coreDone = mood > 0 && energy > 0 && focus > 0 && irritability > 0 && stress > 0;
  const dailyDone = (!tiers?.schoolLoad || schoolLoad !== null) && (!tiers?.kidsDay || kidsDay !== null);
  const trainingDone = soreness > 0 && motivation > 0 && pain !== null && (!pain || painSite !== null);
  const canSave = !!tiers && (!tiers.core || coreDone) && dailyDone && (!tiers.training || trainingDone);

  async function saveCheckinRow(): Promise<string | null> {
    if (!tiers?.core) return null;
    const id = newStressId(today);
    await localUpsert(
      'stress_logs',
      buildCheckinRow({
        id,
        now: new Date(),
        core: {
          mood: mood as Scale5,
          energy: energy as Scale5,
          focus: focus as Scale5,
          irritability: irritability as Scale5,
          stress: stress as Scale5,
        },
        schoolLoad: tiers.schoolLoad ? (schoolLoad ?? undefined) : undefined,
        kidsDay: tiers.kidsDay ? (kidsDay ?? undefined) : undefined,
        sleepHours: tiers.sleep ? sleep : undefined,
        note,
        tags,
      }),
    );
    return id;
  }

  async function onSave() {
    if (!canSave || !tiers) return;
    setBusy(true);
    try {
      if (props.mode === 'checkin') {
        const id = await saveCheckinRow();
        await flushDirty().catch(() => {});
        if (id && shouldOfferSupport({ mood, stress })) setStep({ kind: 'support', stressLogId: id });
        else onClose();
        return;
      }
      // Train: build the recommendation first; rows are written on Start.
      const sleepHours = tiers.sleep ? sleep : (latestSleepToday(todays ?? [], new Date()) ?? sleep);
      const { readiness, recommendation } = buildTrainReadiness({
        session: props.session,
        now: new Date(),
        sleepHours,
        sleepInterruptions: tiers.sleep ? sleepInterruptions : undefined,
        napDurationMin: tiers.sleep ? napDuration : undefined,
        napTiming,
        existing: existingReadiness,
        schoolLoad: tiers.schoolLoad ? (schoolLoad ?? undefined) : latestSchoolLoadToday(todays ?? [], new Date()),
        training: {
          soreness: soreness as Scale5,
          motivation: motivation as Scale5,
          painSite: pain ? (painSite ?? undefined) : undefined,
        },
      });
      setStep({ kind: 'recommend', recommendation, readiness });
    } finally {
      setBusy(false);
    }
  }

  async function onStart() {
    if (props.mode !== 'train' || step.kind !== 'recommend') return;
    setBusy(true);
    try {
      await saveCheckinRow();
      await localUpsert('readiness_logs', step.readiness);
      await persistSessionUpdate(props.session, {
        readinessCompletedAt: new Date().toISOString(),
        mode: step.recommendation.mode,
      });
      await flushDirty().catch(() => {});
      props.onReadinessDone?.();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function onSkipCheck() {
    if (props.mode !== 'train') return;
    setBusy(true);
    try {
      await persistSessionUpdate(props.session, { readinessCompletedAt: new Date().toISOString() });
      props.onReadinessDone?.();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const chip = (on: boolean) =>
    `h-10 px-3 rounded-lg text-sm font-medium border transition-colors ${
      on ? 'bg-amber-600 border-amber-500 text-zinc-950' : 'bg-zinc-800 border-zinc-700 text-zinc-300'
    }`;

  const title = mode === 'checkin' ? 'Check in' : 'Train';

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center p-0 sm:p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkin-sheet-title"
        data-testid="checkin-sheet"
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl max-h-[min(92dvh,760px)] flex flex-col mb-14 sm:mb-0"
      >
        <div className="p-4 border-b border-zinc-800 shrink-0 flex items-center justify-between gap-2">
          <h2 id="checkin-sheet-title" className="text-lg font-semibold text-zinc-100">
            {title}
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
          {step.kind === 'support' && (
            <div className="space-y-3" data-testid="checkin-support">
              <p className="text-sm text-zinc-300">Saved. Rough moment? These are here if you want them.</p>
              <button
                type="button"
                onClick={() => setStep({ kind: 'cbt', stressLogId: step.stressLogId })}
                className="w-full h-12 rounded-xl bg-zinc-800 font-medium"
              >
                Thought record
              </button>
              <button
                type="button"
                onClick={() => setStep({ kind: 'overwhelm' })}
                className="w-full h-12 rounded-xl bg-zinc-800 font-medium"
              >
                Overwhelm protocol
              </button>
              <button type="button" onClick={onClose} className="w-full h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold">
                Done
              </button>
            </div>
          )}

          {step.kind === 'recommend' && props.mode === 'train' && (
            <div className="space-y-3" data-testid="checkin-recommendation">
              <div className="text-xs uppercase tracking-wider text-zinc-500">Suggested mode</div>
              <div
                className={`text-lg font-medium ${
                  step.recommendation.mode === 'standard'
                    ? 'text-emerald-400'
                    : step.recommendation.mode === 'light'
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {MODE_LABEL[step.recommendation.mode]}
              </div>
              <div className="text-xs text-zinc-500">{step.recommendation.reason}</div>
              {step.recommendation.note && <div className="text-xs text-sky-400/90">{step.recommendation.note}</div>}
              <button
                type="button"
                onClick={() => void onStart()}
                disabled={busy}
                className="w-full h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold disabled:opacity-50"
              >
                {step.recommendation.mode === 'skip' ? 'Log recovery day' : `Accept · ${MODE_LABEL[step.recommendation.mode]}`}
              </button>
              <button type="button" onClick={() => setStep({ kind: 'form' })} className="w-full h-10 rounded-xl bg-zinc-800 text-sm">
                Back
              </button>
            </div>
          )}

          {step.kind === 'form' && !tiers && <div className="text-sm text-zinc-500">Loading…</div>}

          {step.kind === 'form' && tiers && (
            <>
              {tiers.core && (
                <section className="space-y-3" aria-label="Core">
                  <ReadinessScale label="Mood" value={mood} onChange={setMood} lowLabel="Low" highLabel="Great" />
                  <ReadinessScale label="Energy" value={energy} onChange={setEnergy} lowLabel="Drained" highLabel="Charged" />
                  <ReadinessScale label="Focus" value={focus} onChange={setFocus} lowLabel="Scattered" highLabel="Locked in" />
                  <ReadinessScale
                    label="Irritability"
                    value={irritability}
                    onChange={setIrritability}
                    lowLabel="Not at all"
                    highLabel="Very"
                  />
                  <ReadinessScale label="Stress" value={stress} onChange={setStress} lowLabel="Calm" highLabel="Very stressed" />
                </section>
              )}
              {tiers.schoolLoad && (
                <section className="space-y-1" aria-label="School load">
                    <div className="text-sm text-zinc-400">School load today</div>
                    <div className="grid grid-cols-4 gap-1">
                      {([
                        [0, 'None'],
                        [1, 'Light'],
                        [2, 'Moderate'],
                        [3, 'Heavy'],
                      ] as const).map(([val, label]) => (
                        <button key={val} type="button" onClick={() => setSchoolLoad(val)} className={`h-12 ${chip(schoolLoad === val)}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                </section>
              )}

              {tiers.kidsDay && (
                <section className="space-y-1" aria-label="Kids day">
                  <div className="text-sm text-zinc-400">Kids day today?</div>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      [false, 'No'],
                      [true, 'Yes'],
                    ] as const).map(([val, label]) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={kidsDay === val}
                        onClick={() => setKidsDay(val)}
                        className={`h-12 ${chip(kidsDay === val)}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {tiers.sleep && (
                <section className="space-y-3" aria-label="Sleep">
                  <ReadinessSlider label="Sleep last night" unit="hrs" value={sleep} min={3} max={10} step={0.5} onChange={setSleep} />
                  {mode === 'train' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowSleepMore((v) => !v)}
                        className="text-xs text-zinc-500 underline underline-offset-2"
                      >
                        {showSleepMore ? 'Less' : 'More'}
                      </button>
                      {showSleepMore && (
                        <div className="space-y-3">
                          <ReadinessCounter label="Sleep interruptions" value={sleepInterruptions} onChange={setSleepInterruptions} />
                          <div className="space-y-2">
                            <div className="text-sm text-zinc-300">Nap yesterday?</div>
                            <div className="flex flex-wrap gap-2">
                              {[0, 20, 30, 60, 90].map((min) => (
                                <button key={min} type="button" onClick={() => setNapDuration(min)} className={chip(napDuration === min)}>
                                  {min === 0 ? 'None' : `${min} min`}
                                </button>
                              ))}
                            </div>
                            {napDuration > 0 && (
                              <div className="flex gap-2">
                                {(['early', 'late'] as const).map((t) => (
                                  <button key={t} type="button" onClick={() => setNapTiming(t)} className={chip(napTiming === t)}>
                                    {t === 'early' ? 'Before 3pm' : '3pm or later'}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {tiers.training && (
                <section className="space-y-3" aria-label="Training">
                  <ReadinessScale label="Soreness" value={soreness} onChange={setSoreness} lowLabel="None" highLabel="Severe" />
                  <ReadinessScale label="Want to train" value={motivation} onChange={setMotivation} lowLabel="Dead" highLabel="Fired up" />
                  <div className="space-y-2">
                    <div className="text-sm text-zinc-400">Any pain?</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => { setPain(false); setPainSite(null); }} className={chip(pain === false)}>
                        No
                      </button>
                      <button type="button" onClick={() => setPain(true)} className={chip(pain === true)}>
                        Yes
                      </button>
                    </div>
                    {pain && (
                      <div className="space-y-2" aria-label="Pain site">
                        {INJURY_SITE_GROUPS.map((g) => (
                          <div key={g.area} className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs text-zinc-500 w-20">{g.area}</span>
                            {g.items.map((it) => (
                              <button key={it.siteKey} type="button" onClick={() => setPainSite(it.siteKey)} className={chip(painSite === it.siteKey)}>
                                {it.label === '—' ? g.area : it.label}
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {tiers.core && (
                <section className="space-y-2" aria-label="Optional">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Note (optional)"
                    className="block w-full h-11 rounded-lg bg-zinc-900 border border-zinc-800 px-3 text-sm text-zinc-200 placeholder:text-zinc-600"
                  />
                  <div className="flex flex-wrap gap-2">
                    {CHECKIN_TAGS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={tags.includes(t)}
                        onClick={() => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]))}
                        className={chip(tags.includes(t))}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <button
                type="button"
                onClick={() => void onSave()}
                disabled={!canSave || busy}
                className="w-full h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold disabled:opacity-50"
              >
                {mode === 'checkin' ? 'Save' : 'See recommendation'}
              </button>
              {mode === 'train' && (
                <button
                  type="button"
                  onClick={() => void onSkipCheck()}
                  disabled={busy}
                  className="w-full text-xs text-zinc-500 underline underline-offset-2"
                >
                  Skip check
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

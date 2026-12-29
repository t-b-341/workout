'use client';

import { useMemo, useRef, useState } from 'react';
import {
  useAllSessions,
  useAllSets,
  useLifts,
  usePrescriptions,
  useQuickLoadouts,
  useWorkoutQueue,
} from '@/lib/hooks';
import {
  buildQuickPrescriptions,
  buildComplexPrescriptions,
  deleteQuickLoadout,
  newLoadoutId,
  parseSetScheme,
  QUICK_DEFAULT_LIFT_IDS,
  QUICK_MAX_LIFTS,
  QUICK_MAX_SETS,
  QUICK_MIN_LIFTS,
  QUICK_PRESETS,
  saveQuickLoadout,
  TIER_DEFAULTS,
  TIER_NAMES,
} from '@/lib/quickSession';
import { addToQueue, queuedSetup, removeQueued, schemeSummary, updateQueued } from '@/lib/workoutQueue';
import { movementFamily } from '@/lib/movementFamilies';
import { useDisabledQuickTiers } from '@/lib/todayPrefs';
import { useComplexes, complexSummary } from '@/lib/complexes';
import { liftForSnap, snapWorkingWeight } from '@/lib/progression';
import { ensureSessionPersisted, getAuthUserId, localUpsert, flushDirty } from '@/lib/sync';
import {
  finalizeWorkoutPauseAtCompletion,
  fmtDurationShort,
  mostRecentWorkingWeight,
  sessionDurationMs,
  sessionFinishHighlights,
  sessionRecapPRs,
} from '@/lib/stats';
import { todayIso } from '@/lib/time';
import type {
  Complex,
  Lift,
  Prescription,
  QueuedMovement,
  QueuedWorkout,
  QuickLoadout,
  QuickSessionTier,
  SessionLabelType,
  SessionLog,
} from '@/lib/types';
import { ExercisePickerSheet } from './ExercisePickerSheet';
import { LiftCard } from './LiftCard';
import { MartialArtsLogger } from './MartialArtsLogger';
import { PageShell } from './PageShell';
import { WorkoutQueueCard } from './WorkoutQueueCard';
import { WorkoutStopwatchBar } from './WorkoutSessionTimer';

const TIER_HEADINGS: Record<QuickSessionTier, string> = {
  coffee: 'Quick/Custom',
  top_set: 'Top Set',
  full: 'Quick Session',
};

const QUICK_TIERS: readonly QuickSessionTier[] = ['coffee', 'top_set', 'full'];

const PULLUP_LIFT_ID = 'p1_bw';

const CUSTOM_DEFAULTS: Record<QuickSessionTier, string[]> = {
  coffee: ['ohp'],
  top_set: ['bp', 'bbr'],
  full: [...QUICK_DEFAULT_LIFT_IDS],
};

function sessionTypeForTier(tier: QuickSessionTier): SessionLabelType {
  if (tier === 'coffee') return 'coffee';
  if (tier === 'top_set') return 'top_set';
  return 'opportunistic';
}

type Props = {
  onBack: () => void;
};

type Step = 'tier' | 'preset' | 'customize' | 'martial_arts';

function shiftSlotsDown<T>(
  prev: Record<number, T>,
  removedIndex: number,
): Record<number, T> {
  const next: Record<number, T> = {};
  for (const [key, val] of Object.entries(prev)) {
    const idx = Number(key);
    if (idx < removedIndex) next[idx] = val;
    else if (idx > removedIndex) next[idx - 1] = val;
  }
  return next;
}

function shiftSlotsForInsert<T>(
  prev: Record<number, T>,
  insertIndex: number,
): Record<number, T> {
  const next: Record<number, T> = {};
  for (const [key, val] of Object.entries(prev)) {
    const idx = Number(key);
    if (idx < insertIndex) next[idx] = val;
    else next[idx + 1] = val;
  }
  return next;
}

function QuickLiftBlock({
  prescription,
  lift,
  session,
  onAddSet,
  extraSets,
}: {
  prescription: Prescription;
  lift: Lift;
  session: SessionLog;
  onAddSet: () => void;
  extraSets: number;
}) {
  const effectivePrescription = {
    ...prescription,
    sets: prescription.sets + extraSets,
  };
  return (
    <div className="space-y-1">
      <LiftCard
        prescription={effectivePrescription}
        lift={lift}
        session={session}
        restTargetSeconds={120}
      />
      <button
        type="button"
        onClick={onAddSet}
        className="w-full h-9 rounded-xl border border-dashed border-zinc-700 text-xs text-zinc-500 hover:text-zinc-300 hover:border-zinc-500 transition-colors"
      >
        + Add set
      </button>
    </div>
  );
}

export function QuickSessionView({ onBack }: Props) {
  const lifts = useLifts();
  const allSets = useAllSets();
  const allSessions = useAllSessions();
  const allPrescriptions = usePrescriptions();
  const complexes = useComplexes();

  const [step, setStep] = useState<Step>('tier');
  const [selectedTier, setSelectedTier] = useState<QuickSessionTier | null>(null);
  const disabledTiers = useDisabledQuickTiers();
  const enabledTiers = QUICK_TIERS.filter((t) => !disabledTiers?.includes(t));
  const showMartialArts = !disabledTiers?.includes('martial_arts');
  // With one option left there is nothing to pick, so open straight to its presets.
  const onlyTier = enabledTiers.length === 1 && !showMartialArts ? enabledTiers[0] : null;
  const savedLoadouts = useQuickLoadouts(onlyTier ?? selectedTier ?? undefined);

  const [liftIds, setLiftIds] = useState<string[]>([]);
  const [activeComplex, setActiveComplex] = useState<Complex | null>(null);
  const [complexWeight, setComplexWeight] = useState<number>(0);
  const [variantIndex, setVariantIndex] = useState<number | null>(null);
  const [addingSlot, setAddingSlot] = useState(false);
  const [confirmDeleteLoadoutId, setConfirmDeleteLoadoutId] = useState<string | null>(null);
  const [savingLoadout, setSavingLoadout] = useState(false);
  const [loadoutLabel, setLoadoutLabel] = useState('');

  const [sessionStarted, setSessionStarted] = useState(false);
  const [session, setSession] = useState<SessionLog | null>(null);
  const [finishBusy, setFinishBusy] = useState(false);
  const [recap, setRecap] = useState<{
    prCount: number;
    completedSets: number;
    durationMs: number | null;
  } | null>(null);
  const [setsOverride, setSetsOverride] = useState<Record<number, number>>({});
  /** What was typed in each movement's "315x8x2" box. */
  const [schemeText, setSchemeText] = useState<Record<number, string>>({});
  const [extraSets, setExtraSets] = useState<Record<string, number>>({});

  const queue = useWorkoutQueue();
  /** Numbers a queued workout was saved with, by position. They replace the defaults. */
  const [queuedMovements, setQueuedMovements] = useState<Record<number, QueuedMovement>>({});
  const [queueLabel, setQueueLabel] = useState('');
  const [editingQueuedId, setEditingQueuedId] = useState<string | null>(null);
  /** The queued workout being done now. It leaves the queue on Finish, so backing out keeps it. */
  const [startedQueuedId, setStartedQueuedId] = useState<string | null>(null);
  const busy = useRef(false);

  const prescriptionFallback = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of allPrescriptions ?? []) {
      m.set(p.liftId, p.weight);
    }
    return m;
  }, [allPrescriptions]);

  const syntheticPrescriptions = useMemo(() => {
    if (activeComplex) {
      return buildComplexPrescriptions(activeComplex, complexWeight);
    }
    if (!allSets || !allSessions) return [];
    return buildQuickPrescriptions(
      liftIds,
      allSets,
      allSessions,
      prescriptionFallback,
      selectedTier ?? 'full',
    );
  }, [activeComplex, complexWeight, liftIds, allSets, allSessions, prescriptionFallback, selectedTier]);

  const liftById = useMemo(() => new Map((lifts ?? []).map((l) => [l.id, l])), [lifts]);

  const displayPrescriptions = useMemo(() => {
    return syntheticPrescriptions.map((synthetic, i) => {
      const p = { ...synthetic, ...(activeComplex ? null : queuedMovements[i]) };
      const scheme = activeComplex ? null : parseSetScheme(schemeText[i] ?? '');
      const snapLift = liftForSnap(p.liftId);
      const weight = activeComplex ? complexWeight : (scheme?.weight ?? p.weight);
      return {
        ...p,
        ...(scheme ? { repMin: scheme.reps, repMax: scheme.reps, notes: 'Quick session' } : {}),
        // Typing a scheme writes its set count to setsOverride, so − / + can still adjust it.
        sets: activeComplex ? p.sets : (setsOverride[i] ?? p.sets),
        // Planks, cardio and the like have no weight to log, whatever was typed.
        weight: snapLift.loadUnit === 'none' ? 0 : snapWorkingWeight(weight, snapLift),
      };
    });
  }, [syntheticPrescriptions, setsOverride, schemeText, queuedMovements, activeComplex, complexWeight]);

  function changeScheme(index: number, text: string) {
    setSchemeText((prev) => ({ ...prev, [index]: text }));
    const scheme = parseSetScheme(text);
    if (scheme) setSetsOverride((prev) => ({ ...prev, [index]: scheme.sets }));
  }

  function resetCustomizeState(nextLiftIds: string[]) {
    setLiftIds(nextLiftIds);
    setActiveComplex(null);
    setComplexWeight(0);
    setSetsOverride({});
    setSchemeText({});
    setExtraSets({});
    setVariantIndex(null);
    setAddingSlot(false);
    setSavingLoadout(false);
    setLoadoutLabel('');
    setQueuedMovements({});
    setQueueLabel('');
    setEditingQueuedId(null);
    setStartedQueuedId(null);
  }

  function selectComplex(c: Complex) {
    const firstLiftId = c.elements[0]?.liftId;
    const recent = firstLiftId
      ? mostRecentWorkingWeight(firstLiftId, allSets ?? [], allSessions ?? [])
      : undefined;
    resetCustomizeState([]);
    setActiveComplex(c);
    setComplexWeight(recent ?? 0);
    setSelectedTier('top_set');
    setStep('customize');
  }

  function chooseTier(tier: QuickSessionTier) {
    setSelectedTier(tier);
    setConfirmDeleteLoadoutId(null);
    setStep('preset');
  }

  function selectLoadout(loadout: QuickLoadout) {
    resetCustomizeState([...loadout.liftIds]);
    setSelectedTier(loadout.tier);
    setStep('customize');
  }

  function loadQueued(row: QueuedWorkout) {
    const setup = queuedSetup(row);
    resetCustomizeState(setup.liftIds);
    setQueuedMovements(setup.movements);
    setSetsOverride(setup.sets);
    setSchemeText(setup.schemeText);
    setActiveComplex(setup.complex);
    setComplexWeight(setup.complexWeight);
    setQueueLabel(row.label);
    setSelectedTier(row.tier);
  }

  function editQueued(row: QueuedWorkout) {
    loadQueued(row);
    setEditingQueuedId(row.id);
    setStep('customize');
  }

  function startQueued(row: QueuedWorkout) {
    void once(async () => {
      loadQueued(row);
      setStartedQueuedId(row.id);
      await startSession(row.tier);
    });
  }

  function showQueue() {
    resetCustomizeState([]);
    setSelectedTier(null);
    setStep('tier');
  }

  /** Ignore a second tap while the first is still saving. */
  async function once(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    try {
      await action();
    } finally {
      busy.current = false;
    }
  }

  async function saveToQueue() {
    const draft = {
      tier: selectedTier ?? 'full',
      label: queueLabel.trim() || (activeComplex?.label ?? ''),
      movements: displayPrescriptions.map(({ liftId, weight, sets, repMin, repMax }) => ({
        liftId,
        weight,
        sets,
        repMin,
        repMax,
      })),
      ...(activeComplex ? { complexId: activeComplex.id } : {}),
    };
    if (editingQueuedId) await updateQueued(editingQueuedId, draft);
    else await addToQueue(draft);
    showQueue();
  }

  if (!lifts || !allSets || !allSessions || allPrescriptions === undefined || !disabledTiers) {
    return <div className="p-6 text-zinc-500">Loading…</div>;
  }

  async function startSession(tier: QuickSessionTier) {
    const row: SessionLog = {
      id: `${todayIso()}-QUICK-${Date.now()}`,
      date: todayIso(),
      templateId: 'QUICK',
      mode: 'standard',
      deload: false,
      sessionType: sessionTypeForTier(tier),
      watchFlags: [],
      startedAt: new Date().toISOString(),
    };
    await localUpsert('session_logs', row);
    setSession(row);
    setSessionStarted(true);
  }

  async function persistLoadout() {
    const tier = selectedTier ?? 'full';
    const label = loadoutLabel.trim();
    if (!label) return;
    const userId = (await getAuthUserId()) ?? '';
    await saveQuickLoadout({
      id: newLoadoutId(),
      userId,
      tier,
      label,
      liftIds: [...liftIds],
    });
    setSavingLoadout(false);
    setLoadoutLabel('');
  }

  async function finishSession() {
    if (!session || !lifts) return;
    setFinishBusy(true);
    try {
      const completedAt = new Date().toISOString();
      const stored = await ensureSessionPersisted(session);
      const finalSession = {
        ...finalizeWorkoutPauseAtCompletion(stored, completedAt),
        completedAt,
      };
      await localUpsert('session_logs', finalSession);
      if (startedQueuedId) await removeQueued(startedQueuedId);
      await flushDirty();
      setSession(finalSession);

      const sessionSets = (allSets ?? []).filter((s) => s.sessionLogId === session.id);
      const highlights = sessionFinishHighlights(finalSession, sessionSets, lifts, [], []);
      const prs = sessionRecapPRs(
        finalSession.id,
        sessionSets,
        allSessions ?? [],
        lifts,
      );
      setRecap({
        prCount: prs.length,
        completedSets: highlights.completedSetCount,
        durationMs: sessionDurationMs(finalSession, sessionSets),
      });
    } finally {
      setFinishBusy(false);
    }
  }

  // ----- Screen 4b: recap -----
  if (recap) {
    return (
      <PageShell className="p-4 space-y-4">
        <div className="rounded-2xl border border-emerald-500/45 bg-emerald-950/40 p-5 space-y-3">
          <h2 className="text-lg font-semibold text-emerald-100">Quick session complete</h2>
          <ul className="text-sm text-zinc-300 space-y-1">
            <li>
              <span className="text-zinc-500">Sets completed:</span> {recap.completedSets}
            </li>
            <li>
              <span className="text-zinc-500">PRs:</span>{' '}
              {recap.prCount > 0 ? recap.prCount : 'none this session'}
            </li>
            {recap.durationMs != null && (
              <li>
                <span className="text-zinc-500">Duration:</span>{' '}
                <span className="font-mono">{fmtDurationShort(recap.durationMs)}</span>
              </li>
            )}
          </ul>
          <button
            type="button"
            onClick={onBack}
            className="w-full h-12 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm"
          >
            Done
          </button>
        </div>
      </PageShell>
    );
  }

  // ----- Screen 4a: active session -----
  if (sessionStarted && session) {
    return (
      <PageShell className="p-4 space-y-4 pb-24">
        <button
          type="button"
          onClick={onBack}
          className="text-sm text-zinc-400 underline underline-offset-2"
        >
          ← Back
        </button>
        <div>
          <h1 className="text-2xl font-semibold text-zinc-100">
            {activeComplex?.label ?? TIER_HEADINGS[selectedTier ?? 'full']}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">Opportunistic · no progression</p>
        </div>
        {session.startedAt && !session.completedAt && <WorkoutStopwatchBar session={session} />}

        <div className="space-y-3">
          {displayPrescriptions.map((p, i) => {
            const lift = liftById.get(p.liftId);
            if (!lift) return null;
            const extra = extraSets[p.id] ?? 0;
            return (
              <QuickLiftBlock
                key={`quick-active-${i}`}
                prescription={p}
                lift={lift}
                session={session}
                extraSets={extra}
                onAddSet={() =>
                  setExtraSets((prev) => ({
                    ...prev,
                    [p.id]: (prev[p.id] ?? 0) + 1,
                  }))
                }
              />
            );
          })}
        </div>

        {!session.completedAt && (
          <button
            type="button"
            disabled={finishBusy}
            onClick={() => void finishSession()}
            className="w-full h-14 rounded-2xl bg-amber-500 text-zinc-950 font-semibold text-lg disabled:opacity-50"
          >
            {finishBusy ? 'Finishing…' : 'Finish Quick Session'}
          </button>
        )}
      </PageShell>
    );
  }

  const queueCard = (
    <WorkoutQueueCard queue={queue ?? []} liftById={liftById} onStart={startQueued} onEdit={editQueued} />
  );

  if (step === 'martial_arts') return <MartialArtsLogger onBack={() => setStep('tier')} onDone={onBack} />;

  // ----- Screen 1: tier picker -----
  if (step === 'tier' && !onlyTier) {
    const tiles: { tier: QuickSessionTier; title: string; desc: string }[] = [
      { tier: 'coffee', title: TIER_NAMES.coffee, desc: 'Pick your lifts · type 315x8x2 to set them up' },
      { tier: 'top_set', title: TIER_NAMES.top_set, desc: '2–3 movements · work up to something heavy' },
      { tier: 'full', title: TIER_NAMES.full, desc: 'Up to 8 movements · off-program · no progression' },
    ];
    return (
      <PageShell className="p-4 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="text-sm text-zinc-400 underline underline-offset-2"
        >
          ← Back
        </button>
        <div>
          <h1 className="text-2xl font-semibold text-zinc-100">Quick Session</h1>
          <p className="text-sm text-zinc-500 mt-1">Pick a style to get going.</p>
        </div>
        {queueCard}
        <div className="space-y-3">
          {tiles.filter((t) => enabledTiers.includes(t.tier)).map((t) => (
            <button
              key={t.tier}
              type="button"
              onClick={() => chooseTier(t.tier)}
              className="w-full text-left rounded-2xl border border-zinc-800 bg-zinc-900 p-5 hover:border-amber-500/60 transition-colors"
            >
              <div className="text-lg font-semibold text-zinc-100">{t.title}</div>
              <div className="text-sm text-zinc-500 mt-1">{t.desc}</div>
            </button>
          ))}
          {showMartialArts && (
            <button
              type="button"
              onClick={() => setStep('martial_arts')}
              className="w-full text-left rounded-2xl border border-zinc-800 bg-zinc-900 p-5 hover:border-amber-500/60 transition-colors"
            >
              <div className="text-lg font-semibold text-zinc-100">Martial arts</div>
              <div className="text-sm text-zinc-500 mt-1">Log the classes you did</div>
            </button>
          )}
        </div>
      </PageShell>
    );
  }

  // ----- Screen 2: preset + saved loadout picker -----
  if (step !== 'customize') {
    const tier = onlyTier ?? selectedTier ?? 'full';
    const presets = QUICK_PRESETS.filter((p) => p.tier === tier);
    const saved = savedLoadouts ?? [];
    const liftNames = (ids: string[]) =>
      ids.map((id) => liftById.get(id)?.name ?? id).join(' · ');
    return (
      <PageShell className="p-4 space-y-4">
        <button
          type="button"
          onClick={() => {
            if (onlyTier) {
              onBack();
              return;
            }
            setStep('tier');
            setSelectedTier(null);
            setConfirmDeleteLoadoutId(null);
          }}
          className="text-sm text-zinc-400 underline underline-offset-2"
        >
          ← Back
        </button>
        <div>
          <h1 className="text-2xl font-semibold text-zinc-100">{TIER_NAMES[tier]}</h1>
          <p className="text-sm text-zinc-500 mt-1">Start from a preset or a saved loadout.</p>
        </div>

        {onlyTier && queueCard}

        <div className="space-y-2">
          <div className="text-xs text-zinc-500 uppercase tracking-wider">Presets</div>
          <ul className="space-y-2">
            {presets.map((preset) => (
              <li key={preset.label}>
                <button
                  type="button"
                  onClick={() => {
                    resetCustomizeState([...preset.liftIds]);
                    setSelectedTier(tier);
                    setStep('customize');
                  }}
                  className="w-full text-left rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 hover:border-zinc-600 transition-colors"
                >
                  <div className="font-medium text-zinc-100">{preset.label}</div>
                  <div className="text-xs text-zinc-500 mt-0.5">{liftNames(preset.liftIds)}</div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {saved.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-zinc-500 uppercase tracking-wider">Saved</div>
            <ul className="space-y-2">
              {saved.map((loadout) => (
                <li
                  key={loadout.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => selectLoadout(loadout)}
                    className="min-w-0 text-left flex-1"
                  >
                    <div className="font-medium text-zinc-100 truncate">{loadout.label}</div>
                    <div className="text-xs text-zinc-500 mt-0.5 truncate">
                      {liftNames(loadout.liftIds)}
                    </div>
                  </button>
                  {confirmDeleteLoadoutId === loadout.id ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-xs text-zinc-500">Delete?</span>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteQuickLoadout(loadout.id);
                          setConfirmDeleteLoadoutId(null);
                        }}
                        className="h-8 px-2 rounded-lg bg-rose-900 text-rose-200 text-xs"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLoadoutId(null)}
                        className="h-8 px-2 rounded-lg bg-zinc-800 text-zinc-300 text-xs"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteLoadoutId(loadout.id)}
                      aria-label={`Delete ${loadout.label}`}
                      className="shrink-0 h-8 w-8 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-400 flex items-center justify-center hover:text-rose-400 transition-colors"
                    >
                      −
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(complexes ?? []).length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-zinc-500 uppercase tracking-wider">Complexes</div>
            {(complexes ?? []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectComplex(c)}
                className="w-full text-left rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 active:bg-zinc-900"
              >
                <div className="font-medium text-zinc-100">{c.label}</div>
                <div className="text-xs text-zinc-400 font-mono">
                  {complexSummary(c.elements, (id) => (lifts ?? []).find((l) => l.id === id)?.name ?? id)}
                </div>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            resetCustomizeState([...CUSTOM_DEFAULTS[tier]]);
            setSelectedTier(tier);
            setStep('customize');
          }}
          className="w-full h-11 rounded-2xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:text-zinc-200 hover:border-zinc-500 transition-colors"
        >
          Custom — start from scratch
        </button>
      </PageShell>
    );
  }

  // ----- Screen 3: customize (pre-start) -----
  const tier = selectedTier ?? 'full';
  const tierDefaults = TIER_DEFAULTS[tier];
  const complexSnapLift = activeComplex?.elements[0]?.liftId;
  const complexSnappedWeight = complexSnapLift
    ? snapWorkingWeight(complexWeight, liftForSnap(complexSnapLift))
    : complexWeight;

  return (
    <PageShell className="p-4 space-y-4">
      <button
        type="button"
        onClick={() => {
          if (editingQueuedId) {
            showQueue();
            return;
          }
          setActiveComplex(null);
          setStep('preset');
          setVariantIndex(null);
          setAddingSlot(false);
          setSavingLoadout(false);
        }}
        className="text-sm text-zinc-400 underline underline-offset-2"
      >
        ← Back
      </button>
      <div>
        <h1 className="text-2xl font-semibold text-zinc-100">
          {activeComplex?.label ?? TIER_HEADINGS[tier]}
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          {activeComplex ? 'Complex · shared bar weight · no progression' : 'Off-program, no progression.'}
        </p>
        {!activeComplex && (
          <p className="text-xs text-zinc-600 mt-0.5">
            {liftIds.length} movement{liftIds.length !== 1 ? 's' : ''} · max {QUICK_MAX_LIFTS} ·{' '}
            {tierDefaults.sets}×{tierDefaults.repMin}–{tierDefaults.repMax} default
          </p>
        )}
      </div>

      {activeComplex ? (
        <>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
            <div className="text-xs text-zinc-500">Bar weight</div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setComplexWeight((w) => Math.max(0, w - 5))}
                disabled={complexWeight <= 0}
                aria-label="Decrease bar weight"
                className="h-10 w-10 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-lg flex items-center justify-center disabled:opacity-30"
              >
                −
              </button>
              <span className="font-mono text-lg text-zinc-100 w-16 text-center">
                {complexSnappedWeight}
              </span>
              <button
                type="button"
                onClick={() => setComplexWeight((w) => w + 5)}
                aria-label="Increase bar weight"
                className="h-10 w-10 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-lg flex items-center justify-center"
              >
                +
              </button>
              <span className="text-xs text-zinc-500">lb</span>
            </div>
          </div>

          <div className="space-y-2">
            {displayPrescriptions.map((p, i) => {
              const lift = liftById.get(p.liftId);
              if (!lift) return null;
              return (
                <div
                  key={`complex-prestart-${i}`}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="font-medium text-zinc-100">{lift.name}</div>
                  <div className="text-sm text-zinc-500 font-mono">
                    × {p.repMin} @ {p.weight} lb
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
      <div className="space-y-3">
        {displayPrescriptions.map((p, i) => {
          const lift = liftById.get(p.liftId);
          if (!lift) return null;
          const slotSets = p.sets;
          const typed = schemeText[i] ?? '';
          return (
            <div
              key={`quick-prestart-${i}`}
              className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-zinc-100">{lift.name}</div>
                  <div className="text-sm text-zinc-500 mt-0.5">
                    {schemeSummary(p, lift)}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSetsOverride((prev) => ({
                        ...prev,
                        [i]: Math.max(1, (prev[i] ?? p.sets) - 1),
                      }))
                    }
                    disabled={slotSets <= 1}
                    aria-label="Fewer sets"
                    className="h-8 w-8 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-base flex items-center justify-center disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="font-mono text-sm text-zinc-200 w-5 text-center">{slotSets}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSetsOverride((prev) => ({
                        ...prev,
                        [i]: Math.min(QUICK_MAX_SETS, (prev[i] ?? p.sets) + 1),
                      }))
                    }
                    disabled={slotSets >= QUICK_MAX_SETS}
                    aria-label="More sets"
                    className="h-8 w-8 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-base flex items-center justify-center disabled:opacity-30"
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <input
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={typed}
                  onChange={(e) => changeScheme(i, e.target.value)}
                  placeholder={lift.loadUnit === 'none' ? `0x3x${p.repMax}` : '315x8x2'}
                  aria-label={`${lift.name}: weight x sets x reps`}
                  className="w-full h-11 rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-base font-mono text-zinc-100 placeholder:text-zinc-600"
                />
                {typed.trim() !== '' && !parseSetScheme(typed) && (
                  <p className="text-xs text-amber-400">Type it like 315x8x2: weight, sets (up to {QUICK_MAX_SETS}), reps.</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVariantIndex(i)}
                  className="flex-1 h-9 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-sm text-zinc-300"
                >
                  {movementFamily(lift)} ▾
                </button>
                {liftIds.length < QUICK_MAX_LIFTS && (
                  <button
                    type="button"
                    onClick={() => {
                      setLiftIds((prev) => {
                        const next = [...prev];
                        next.splice(i + 1, 0, prev[i]);
                        return next;
                      });
                      setSetsOverride((prev) => shiftSlotsForInsert(prev, i + 1));
                      setSchemeText((prev) => shiftSlotsForInsert(prev, i + 1));
                      setQueuedMovements((prev) => shiftSlotsForInsert(prev, i + 1));
                    }}
                    aria-label={`Duplicate ${lift.name}`}
                    className="shrink-0 h-9 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-sm text-zinc-300"
                  >
                    Dup
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLiftIds((prev) => prev.filter((_, idx) => idx !== i));
                    setSetsOverride((prev) => shiftSlotsDown(prev, i));
                    setSchemeText((prev) => shiftSlotsDown(prev, i));
                    setQueuedMovements((prev) => shiftSlotsDown(prev, i));
                    setVariantIndex((vi) => {
                      if (vi === null) return null;
                      if (vi === i) return null;
                      if (vi > i) return vi - 1;
                      return vi;
                    });
                  }}
                  disabled={liftIds.length <= QUICK_MIN_LIFTS}
                  aria-label={`Remove ${lift.name}`}
                  className="shrink-0 h-9 w-9 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-400 flex items-center justify-center text-lg disabled:opacity-30 hover:text-rose-400 transition-colors"
                >
                  −
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {liftIds.length < QUICK_MAX_LIFTS && (
        <button
          type="button"
          onClick={() => setAddingSlot(true)}
          className="w-full h-11 rounded-2xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:text-zinc-200 hover:border-zinc-500 transition-colors flex items-center justify-center gap-2"
        >
          <span className="text-lg leading-none">+</span>
          Add movement
        </button>
      )}
      {tier === 'coffee' && liftIds.length < QUICK_MAX_LIFTS && !liftIds.some((id) => id.startsWith('p1_')) && (
        <button
          type="button"
          onClick={() => setLiftIds((prev) => [...prev, PULLUP_LIFT_ID])}
          className="w-full h-11 rounded-2xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:text-zinc-200 hover:border-zinc-500 transition-colors"
        >
          + Pull-ups
        </button>
      )}

      {savingLoadout ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3 space-y-2">
          <input
            type="text"
            value={loadoutLabel}
            onChange={(e) => setLoadoutLabel(e.target.value)}
            placeholder="Loadout name"
            aria-label="Loadout name"
            className="w-full h-10 rounded-lg bg-zinc-900 border border-zinc-700 px-3 text-sm text-zinc-100 placeholder:text-zinc-600"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!loadoutLabel.trim()}
              onClick={() => void persistLoadout()}
              className="flex-1 h-10 rounded-lg bg-amber-500 text-zinc-950 text-sm font-medium disabled:opacity-40"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setSavingLoadout(false);
                setLoadoutLabel('');
              }}
              className="flex-1 h-10 rounded-lg bg-zinc-800 text-zinc-300 text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setSavingLoadout(true)}
          className="w-full h-10 rounded-xl border border-zinc-800 bg-zinc-900/50 text-xs text-zinc-400 hover:text-zinc-200 hover:border-zinc-700 transition-colors"
        >
          Save loadout
        </button>
      )}
        </>
      )}

      <input
        type="text"
        value={queueLabel}
        onChange={(e) => setQueueLabel(e.target.value)}
        placeholder={editingQueuedId ? 'Name (optional)' : 'Name for the queue (optional)'}
        aria-label="Queued workout name"
        maxLength={60}
        className="w-full h-11 rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-base text-zinc-100 placeholder:text-zinc-600"
      />
      {editingQueuedId ? (
        <button
          type="button"
          onClick={() => void once(saveToQueue)}
          className="w-full h-14 rounded-2xl bg-amber-500 text-zinc-950 font-semibold text-lg"
        >
          Save changes
        </button>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void once(saveToQueue)}
            className="flex-1 h-14 rounded-2xl border border-zinc-700 bg-zinc-800 text-zinc-100 font-semibold"
          >
            Add to queue
          </button>
          <button
            type="button"
            onClick={() => void once(() => startSession(tier))}
            className="flex-1 h-14 rounded-2xl bg-amber-500 text-zinc-950 font-semibold"
          >
            Start {TIER_HEADINGS[tier]}
          </button>
        </div>
      )}

      {variantIndex != null && (
        <ExercisePickerSheet
          title="Swap movement"
          subtitle="Session only — does not change your program."
          lifts={lifts}
          currentLift={liftById.get(liftIds[variantIndex])}
          onPick={(lift) => {
            setLiftIds((prev) => prev.map((id, i) => (i === variantIndex ? lift.id : id)));
            setSetsOverride((prev) => {
              const next = { ...prev };
              delete next[variantIndex];
              return next;
            });
            setSchemeText((prev) => {
              const next = { ...prev };
              delete next[variantIndex];
              return next;
            });
            setQueuedMovements((prev) => {
              const next = { ...prev };
              delete next[variantIndex];
              return next;
            });
            setVariantIndex(null);
          }}
          onClose={() => setVariantIndex(null)}
        />
      )}

      {addingSlot && (
        <ExercisePickerSheet
          title="Add movement"
          subtitle="Appended to the end of your quick session."
          lifts={lifts}
          onPick={(lift) => {
            setLiftIds((prev) => [...prev, lift.id]);
            setAddingSlot(false);
          }}
          onClose={() => setAddingSlot(false)}
        />
      )}
    </PageShell>
  );
}

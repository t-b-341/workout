'use client';

import {
  setAutoRaise,
  useAutoRaise,
  setHidePrescribed,
  useHidePrescribed,
  useDisabledTemplateIds,
  toggleTemplateDisabled,
  useDisabledMeasureFields,
  toggleMeasureFieldDisabled,
  OPTIONAL_QUICK_TIERS,
  toggleQuickTierDisabled,
  useDisabledQuickTiers,
} from '@/lib/todayPrefs';
import { useState } from 'react';
import { TIER_NAMES } from '@/lib/quickSession';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDb } from '@/lib/db';
import { sortTemplatesProgramOrder } from '@/lib/seed';

const MEASURE_FIELDS: { key: string; label: string }[] = [
  { key: 'waist', label: 'Waist (narrowest)' },
  { key: 'abdomen', label: 'Abdomen (navel)' },
  { key: 'hips', label: 'Hips (widest)' },
  { key: 'bicep', label: 'Bicep (flexed)' },
  { key: 'thigh', label: 'Thigh (mid, relaxed)' },
];

export function TodayPrescribedPrefCard() {
  const hidden = useHidePrescribed();
  const disabledIds = useDisabledTemplateIds();
  const templates = useLiveQuery(
    async () => (await getDb().templates.toArray()).filter((t) => t.id !== 'QUICK'),
    [],
  ) ?? [];
  const orderedTemplates = sortTemplatesProgramOrder(templates);

  async function toggle() {
    await setHidePrescribed(!hidden);
  }

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-2">
      <div className="text-xs uppercase tracking-wider text-zinc-500">Today tab</div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-zinc-200">Hide prescribed sessions on Today</div>
          <p className="text-xs text-zinc-500 mt-1">
            Hides the scheduled-session prompt and planner on the Today tab. Your Quick Session and
            trackers stay. Applies on all your devices.
          </p>
        </div>
        {hidden ? (
          <button
            type="button"
            aria-pressed="true"
            aria-label="Show prescribed sessions on Today"
            onClick={() => void toggle()}
            className="shrink-0 h-9 w-14 rounded-full relative transition-colors bg-amber-500"
          >
            <span className="absolute top-1 left-6 h-7 w-7 rounded-full bg-zinc-950 transition-[left]" />
          </button>
        ) : (
          <button
            type="button"
            aria-pressed="false"
            aria-label="Hide prescribed sessions on Today"
            onClick={() => void toggle()}
            className="shrink-0 h-9 w-14 rounded-full relative transition-colors bg-zinc-700"
          >
            <span className="absolute top-1 left-1 h-7 w-7 rounded-full bg-zinc-950 transition-[left]" />
          </button>
        )}
      </div>
      <div className="border-t border-zinc-800 pt-3 mt-1 space-y-2">
        <div className="text-sm font-medium text-zinc-200">Visible templates</div>
        <p className="text-xs text-zinc-500">
          Choose which prescribed workouts appear in the Today picker. Disabling all reverts to showing all. Applies on all your devices.
        </p>
        <div className="space-y-1.5">
          {orderedTemplates.map((t) => {
            const enabled = !disabledIds.includes(t.id);
            return (
              <div key={t.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-sm text-zinc-200 font-mono">{t.id}</span>
                  <span className="text-xs text-zinc-500 ml-2">{t.name}</span>
                </div>
                <button
                  type="button"
                  aria-pressed={enabled}
                  aria-label={enabled ? `Hide ${t.id}` : `Show ${t.id}`}
                  onClick={() => void toggleTemplateDisabled(t.id)}
                  className={`shrink-0 h-7 w-12 rounded-full relative transition-colors ${enabled ? 'bg-amber-500' : 'bg-zinc-700'}`}
                >
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-zinc-950 transition-[left] ${enabled ? 'left-6' : 'left-1'}`} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AutoRaiseCard() {
  const stored = useAutoRaise();
  // Shown at once: Safari can miss the live update during the first sync.
  const [tapped, setTapped] = useState<boolean | null>(null);
  const on = tapped ?? stored === true;

  function toggle() {
    setTapped(!on);
    void setAutoRaise(!on);
  }

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-zinc-200">Raise weights automatically</div>
        <p className="text-xs text-zinc-500 mt-1">
          When on, hitting all your reps on a planned day raises that lift next time. Off means weights
          change only when you edit them. Applies on all your devices.
        </p>
      </div>
      <button
        type="button"
        aria-pressed={on}
        aria-label={on ? 'Turn off automatic increases' : 'Turn on automatic increases'}
        onClick={toggle}
        className={`shrink-0 h-9 w-14 rounded-full relative transition-colors ${on ? 'bg-amber-500' : 'bg-zinc-700'}`}
      >
        <span className={`absolute top-1 h-7 w-7 rounded-full bg-zinc-950 transition-[left] ${on ? 'left-6' : 'left-1'}`} />
      </button>
    </div>
  );
}

export function VisibleMeasurementsCard() {
  const disabledMeasureFields = useDisabledMeasureFields();

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-2">
      <div className="text-xs uppercase tracking-wider text-zinc-500">Visible measurements</div>
      <p className="text-xs text-zinc-500">
        Choose which measurement fields appear in the Weekly tracker. Applies on all your devices.
      </p>
      <div className="space-y-1.5">
        {MEASURE_FIELDS.map((f) => {
          const enabled = !disabledMeasureFields.includes(f.key);
          return (
            <div key={f.key} className="flex items-center justify-between gap-3">
              <span className="text-sm text-zinc-200">{f.label}</span>
              <button
                type="button"
                aria-pressed={enabled}
                aria-label={enabled ? `Hide ${f.label}` : `Show ${f.label}`}
                onClick={() => void toggleMeasureFieldDisabled(f.key)}
                className={`shrink-0 h-7 w-12 rounded-full relative transition-colors ${enabled ? 'bg-amber-500' : 'bg-zinc-700'}`}
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-zinc-950 transition-[left] ${enabled ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function QuickSessionLengthsCard() {
  const disabled = useDisabledQuickTiers() ?? [];

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-2">
      <div className="text-xs uppercase tracking-wider text-zinc-500">Quick Session options</div>
      <p className="text-xs text-zinc-500">
        {TIER_NAMES.coffee} always shows. With the others off, Quick Session opens straight to it. Applies on all your devices.
      </p>
      <div className="space-y-1.5">
        {([...OPTIONAL_QUICK_TIERS, 'martial_arts'] as const).map((tier) => {
          const enabled = !disabled.includes(tier);
          const name = tier === 'martial_arts' ? 'Martial arts' : TIER_NAMES[tier];
          return (
            <div key={tier} className="flex items-center justify-between gap-3">
              <span className="text-sm text-zinc-200">{name}</span>
              <button
                type="button"
                aria-pressed={enabled}
                aria-label={enabled ? `Hide ${name}` : `Show ${name}`}
                onClick={() => void toggleQuickTierDisabled(tier)}
                className={`shrink-0 h-7 w-12 rounded-full relative transition-colors ${enabled ? 'bg-amber-500' : 'bg-zinc-700'}`}
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-zinc-950 transition-[left] ${enabled ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

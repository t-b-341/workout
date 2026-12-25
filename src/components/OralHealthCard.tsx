'use client';

import { useOralHealthForDate } from '@/lib/hooks';
import { flushDirty, localUpsert } from '@/lib/sync';
import { addDaysIso, fmtDate, todayIso } from '@/lib/time';
import type { OralHealthLog } from '@/lib/types';
import { CollapsibleCard } from './CollapsibleCard';

function oralRowSummary(row: OralHealthLog | undefined): string {
  if (!row) return 'Not logged';
  const n = [row.tongueScrape, row.brush, row.floss, row.mouthwash].filter(Boolean).length;
  if (n === 0) return 'Not logged';
  if (n === 4) return 'All done';
  return `${n} of 4`;
}

/** Oral health row. Asks about yesterday, because today isn't over yet. */
export function OralHealthYesterdayRow() {
  const date = addDaysIso(todayIso(), -1);
  const row = useOralHealthForDate(date);
  return (
    <CollapsibleCard sectionId="oral" title="Oral health yesterday" summary={oralRowSummary(row)}>
      <OralHealthCard date={date} />
    </CollapsibleCard>
  );
}

const ORAL_ITEMS = [
  {
    key: 'tongueScrape' as const,
    label: 'Tongue scrape',
    hint: 'Morning — removes overnight bacteria',
  },
  {
    key: 'brush' as const,
    label: 'Brush',
    hint: '2 min, soft bristle',
  },
  {
    key: 'floss' as const,
    label: 'Floss',
    hint: 'Before brushing ideally',
  },
  {
    key: 'mouthwash' as const,
    label: 'Mouthwash',
    hint: '30 min gap from brushing',
  },
];

function OralHealthCard({ date }: { date: string }) {
  const existing = useOralHealthForDate(date);
  const state = {
    tongueScrape: existing?.tongueScrape ?? false,
    brush: existing?.brush ?? false,
    floss: existing?.floss ?? false,
    mouthwash: existing?.mouthwash ?? false,
  };

  const allDone = state.tongueScrape && state.brush
    && state.floss && state.mouthwash;

  async function toggle(
    key: keyof typeof state,
  ) {
    const next = { ...state, [key]: !state[key] };
    const allD = next.tongueScrape && next.brush
      && next.floss && next.mouthwash;
    await localUpsert('oral_health_logs', {
      id: `oral-${date}`,
      date,
      ...next,
      allDone: allD,
      updatedAt: new Date().toISOString(),
    });
    await flushDirty().catch(() => {});
  }

  return (
    <div className="rounded-2xl border border-zinc-800
      bg-zinc-900 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wide
            text-zinc-500">Oral health</div>
          <div className="text-sm font-medium text-zinc-200">
            What did you do yesterday, {fmtDate(date)}?
          </div>
        </div>
        {allDone && (
          <span className="text-[10px] text-emerald-400
            border border-emerald-800/40 rounded-full
            px-2 py-0.5">
            All done ✓
          </span>
        )}
      </div>
      <div className="space-y-2">
        {ORAL_ITEMS.map(({ key, label, hint }) => (
          <button
            key={key}
            type="button"
            aria-pressed={state[key]}
            onClick={() => void toggle(key)}
            className={`w-full flex items-center gap-3
              rounded-xl px-3 py-2.5 border transition-colors
              text-left ${
              state[key]
                ? 'border-emerald-800/50 bg-emerald-950/20'
                : 'border-zinc-800 bg-zinc-900/50'
            }`}
          >
            <div className={`h-4 w-4 rounded border
              flex items-center justify-center shrink-0 ${
              state[key]
                ? 'bg-emerald-600 border-emerald-500'
                : 'border-zinc-600'
            }`}>
              {state[key] && (
                <span className="text-[10px] text-white">✓</span>
              )}
            </div>
            <div>
              <div className={`text-xs font-medium ${
                state[key] ? 'text-emerald-300' : 'text-zinc-300'
              }`}>{label}</div>
              <div className="text-[10px] text-zinc-600">
                {hint}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

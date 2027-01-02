'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, type ReactNode } from 'react';
import {
  BEST_PARAMS,
  bestFilterOptions,
  bestSets,
  parseBestFilter,
  rankableSets,
  type RankableSet,
} from '@/lib/prBests';
import { fmtDate } from '@/lib/time';
import type { Lift, SessionLog, SetLog } from '@/lib/types';

function loadLabel({ liftId, weight }: RankableSet): string {
  if (liftId === 'p1_assisted') {
    if (weight === 0) return 'Unassisted';
    return weight < 0 ? `${-weight} lb added` : `${weight} lb assist`;
  }
  return weight === 0 ? 'Bodyweight' : `${weight} lb`;
}

function FilterSelect({
  label,
  value,
  onChange,
  className = '',
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`block min-w-0 space-y-1 ${className}`}>
      <span className="text-xs text-zinc-500">{label}</span>
      <span className="relative block">
        {/* WebKit on Linux (the e2e Safari) paints a light box over the dark background unless appearance is off. */}
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block h-11 w-full min-w-0 appearance-none truncate rounded-xl border border-zinc-700 bg-zinc-900 pl-3 pr-9 text-sm text-zinc-100"
        >
          {children}
        </select>
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-zinc-500"
        >
          <path d="M5 7.5 L10 12.5 L15 7.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </label>
  );
}

/** Best set at each rep count, filtered by exercise, reps and time. Filters live in the address so Back keeps them. */
export function PrBests({ sessions, sets, lifts }: { sessions: SessionLog[]; sets: SetLog[]; lifts: Lift[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ranked = useMemo(() => rankableSets(sets, sessions, lifts), [sets, sessions, lifts]);
  const options = useMemo(() => bestFilterOptions(ranked), [ranked]);
  const filter = useMemo(() => parseBestFilter(searchParams), [searchParams]);
  const groups = useMemo(() => bestSets(ranked, filter), [ranked, filter]);
  const filtered = filter.liftId !== null || filter.reps !== null || filter.period !== null;

  function setParams(changes: Partial<Record<keyof typeof BEST_PARAMS, string>>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      const name = BEST_PARAMS[key as keyof typeof BEST_PARAMS];
      if (value) params.set(name, value);
      else params.delete(name);
    }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  if (ranked.length === 0) {
    return <div className="text-zinc-500 text-sm">No bests yet. They show up once you log sets.</div>;
  }

  // A value from the address that was never logged still needs an option, or the filter would read "All".
  const { liftId, reps, period } = filter;
  const unknownLift = liftId !== null && !options.lifts.some((l) => l.id === liftId);
  const unknownReps = reps !== null && !options.reps.includes(reps);
  const unknownPeriod = period !== null && ![...options.years, ...options.months].includes(period);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <FilterSelect label="Exercise" value={liftId ?? ''} onChange={(v) => setParams({ liftId: v })} className="col-span-2">
          <option value="">All exercises</option>
          {unknownLift && <option value={liftId}>{lifts.find((l) => l.id === liftId)?.name ?? liftId}</option>}
          {options.lifts.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Reps" value={reps === null ? '' : String(reps)} onChange={(v) => setParams({ reps: v })}>
          <option value="">All reps</option>
          {unknownReps && <option value={reps}>{reps}</option>}
          {options.reps.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="When" value={period ?? ''} onChange={(v) => setParams({ period: v })}>
          <option value="">All time</option>
          {unknownPeriod && <option value={period}>{period}</option>}
          <optgroup label="Year">
            {options.years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </optgroup>
          <optgroup label="Month">
            {options.months.map((m) => (
              <option key={m} value={m}>{fmtDate(`${m}-01`, 'MMMM yyyy')}</option>
            ))}
          </optgroup>
        </FilterSelect>
      </div>

      {filtered && (
        <button
          type="button"
          onClick={() => setParams({ liftId: '', reps: '', period: '' })}
          className="h-11 px-1 text-sm font-medium text-amber-400 hover:text-amber-300"
        >
          Clear filters
        </button>
      )}

      {groups.length === 0 && <div className="text-zinc-500 text-sm">No sets match these filters.</div>}
      {groups.map((group) => (
        <div key={group.liftId} className="rounded-2xl bg-zinc-900 border border-zinc-800 p-3">
          <Link
            href={`/lifts/${group.liftId}`}
            className="flex min-h-11 items-center font-medium text-zinc-100 hover:text-amber-400"
          >
            {group.liftName}
          </Link>
          <div className="divide-y divide-zinc-800">
            {group.bests.map((b) => (
              <div key={b.setId} data-testid="best-row" className="grid grid-cols-[4.5rem_1fr_auto] items-baseline gap-2 py-2">
                <span className="text-sm text-zinc-400">{b.reps} {b.reps === 1 ? 'rep' : 'reps'}</span>
                <span className="font-mono text-amber-400">{loadLabel(b)}</span>
                <span className="text-xs text-zinc-500">
                  {b.openingPr ? 'Opening PR' : fmtDate(b.date, 'MMM d, yyyy')}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

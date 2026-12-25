'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import {
  BONK_MIN_SAMPLES,
  BONK_WINDOW_DAYS,
  buildBonkPatterns,
  type BonkComparison,
  type DesireSplit,
} from '@/lib/bonkPatterns';
import { getDb } from '@/lib/db';
import { addDaysIso, todayIso } from '@/lib/time';
import type { BonkCheckin, BonkDrink } from '@/lib/types';
import { buildWorkdayLogsExport } from '@/lib/workday';

const LABEL: Record<BonkComparison['key'], string> = {
  sleep: 'Sleep that night',
  mood: 'Next-day mood',
  energy: 'Next-day energy',
};

function value(key: BonkComparison['key'], avg: number | null): string {
  if (avg == null) return '—';
  return key === 'sleep' ? `${avg.toFixed(1)} h` : avg.toFixed(1);
}

/** "2 more after drinking and 3 more after no drinks" */
function stillNeeded({ drinking, dry }: BonkComparison): string {
  return [
    { n: BONK_MIN_SAMPLES - drinking.days, side: 'after drinking' },
    { n: BONK_MIN_SAMPLES - dry.days, side: 'after no drinks' },
  ]
    .filter(({ n }) => n > 0)
    .map(({ n, side }) => `${n} more ${side}`)
    .join(' and ');
}

function splitText(split: DesireSplit, on: string): string {
  return `${on}: ${split.on.avg.toFixed(1)}, vs ${split.off.avg.toFixed(1)} on other days`;
}

/** Last 30 days: how drinking and desire line up with sleep, mood, energy, work and training. */
export function BonkPatternsCard({ entries, drinks }: { entries: BonkCheckin[]; drinks: BonkDrink[] }) {
  const today = todayIso();
  const start = addDaysIso(today, -(BONK_WINDOW_DAYS - 1));
  const logs = useLiveQuery(async () => {
    const db = getDb();
    const [sleep, checkins, sessions, settings] = await Promise.all([
      db.sleep_logs.where('date').aboveOrEqual(start).toArray(),
      db.stress_logs.where('date').aboveOrEqual(start).toArray(),
      db.session_logs.where('date').aboveOrEqual(start).toArray(),
      db.user_settings.toArray(),
    ]);
    const workDates = buildWorkdayLogsExport(settings).filter((w) => w.shift !== 'off').map((w) => w.date);
    return { sleep, checkins, sessions, workDates };
  }, [start]);
  if (!logs) return null;

  const p = buildBonkPatterns({ today, entries, drinks, ...logs });
  const drinkLines = [
    ...(p.drinksPerDrinkingDay != null ? [`Drinks per drinking day: ${p.drinksPerDrinkingDay.toFixed(1)}`] : []),
    ...(p.usualFirstDrink ? [`Usual first drink: ${p.usualFirstDrink}`] : []),
    ...(p.usualLastDrink ? [`Usual last drink: ${p.usualLastDrink}`] : []),
  ];
  const desireLines = [
    ...p.desire.timeOfDay.map((g) => `In the ${g.label}: ${g.avg.toFixed(1)}`),
    ...p.desire.context.map((g) => `With “${g.label}”: ${g.avg.toFixed(1)}`),
    ...(p.desire.workday ? [splitText(p.desire.workday, 'On work days')] : []),
    ...(p.desire.workout ? [splitText(p.desire.workout, 'On workout days')] : []),
  ];

  return (
    <section aria-label="Bonk patterns" className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-4">
      <div>
        <h2 className="font-medium">Bonk patterns</h2>
        <p className="text-xs text-zinc-500">
          Last {BONK_WINDOW_DAYS} days: {p.drinkingDays} with drinks, {p.dryDays} without, {p.unknownDays} unknown. These show
          what tends to go together, not what causes what.
        </p>
      </div>

      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-zinc-500">
            <th className="text-left font-normal pb-2">
              <span className="sr-only">Measure</span>
            </th>
            <th className="text-right font-normal pb-2">After drinking</th>
            <th className="text-right font-normal pb-2 pl-3">After no drinks</th>
          </tr>
        </thead>
        <tbody>
          {p.comparisons.map((c) => (
            <tr key={c.key} className="border-t border-zinc-800">
              <th scope="row" className="text-left font-normal text-zinc-300 py-2 pr-2">
                {LABEL[c.key]}
              </th>
              {c.ready ? (
                [c.drinking, c.dry].map((side, i) => (
                  <td key={i} className="text-right py-2">
                    <span className="font-mono text-zinc-100">{value(c.key, side.avg)}</span>
                    <span className="block text-[11px] text-zinc-500">{side.days} days</span>
                  </td>
                ))
              ) : (
                <td colSpan={2} className="text-right text-xs text-zinc-500 py-2">
                  Needs {stillNeeded(c)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="space-y-1">
        <h3 className="text-sm text-zinc-300">When you drink</h3>
        {drinkLines.length > 0 ? (
          <ul className="space-y-1 text-sm text-zinc-400">
            {drinkLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-zinc-500">Shows once there are {BONK_MIN_SAMPLES} drinking days.</p>
        )}
      </div>

      <div className="space-y-1">
        <h3 className="text-sm text-zinc-300">Average desire to drink</h3>
        {desireLines.length > 0 ? (
          <ul className="space-y-1 text-sm text-zinc-400">
            {desireLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-zinc-500">Shows once a group has {BONK_MIN_SAMPLES} check-ins.</p>
        )}
      </div>
    </section>
  );
}

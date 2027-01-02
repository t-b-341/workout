'use client';

import { useMemo } from 'react';
import { useAllBodyMeasurements, useAllBodyweight } from '@/lib/hooks';
import { fmtDate, todayIso } from '@/lib/time';
import { CollapsibleCard } from './CollapsibleCard';

/** Weekly reminder + last-logged cards for bodyweight / measurements (moved from Today to Daily Check-In, task 006). */

function daysSince(latestIso: string | null, today: string): number {
  if (!latestIso) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(`${today}T00:00:00`) - Date.parse(`${latestIso}T00:00:00`);
  return Math.floor(ms / (24 * 60 * 60 * 1000));
}

function computeWeeklyTrackingFlags(
  today: string,
  bodyweight: { date: string }[],
  measurements: { date: string }[],
): { bodyweightOverdue: boolean; measurementsOverdue: boolean } {
  const latestBwDate = bodyweight.length > 0 ? bodyweight[bodyweight.length - 1].date : null;
  const latestMeasureDate = measurements.length > 0 ? measurements[measurements.length - 1].date : null;
  return {
    bodyweightOverdue: daysSince(latestBwDate, today) >= 7,
    measurementsOverdue: daysSince(latestMeasureDate, today) >= 7,
  };
}

function WeeklyTrackingReminder({
  bodyweightOverdue,
  measurementsOverdue,
}: {
  bodyweightOverdue: boolean;
  measurementsOverdue: boolean;
}) {
  return (
    <div className="rounded-2xl border border-amber-500/45 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
      <div className="font-medium">Weekly tracking reminder</div>
      <div className="text-amber-200/85 text-xs mt-1">
        {bodyweightOverdue && measurementsOverdue
          ? 'Bodyweight and body measurements are 1+ week old.'
          : bodyweightOverdue
            ? 'Bodyweight is 1+ week old.'
            : 'Body measurements are 1+ week old.'}
      </div>
    </div>
  );
}

export function BodyTrackingCards({
  showWeekly,
  showLastLogged,
}: {
  showWeekly: boolean;
  showLastLogged: boolean;
}) {
  const allBodyweight = useAllBodyweight();
  const allMeasurements = useAllBodyMeasurements();
  const weeklyFlags = useMemo(
    () => computeWeeklyTrackingFlags(todayIso(), allBodyweight ?? [], allMeasurements ?? []),
    [allBodyweight, allMeasurements],
  );
  const lastWeighIn = allBodyweight?.length ? allBodyweight[allBodyweight.length - 1] : null;
  const lastMeasurement = allMeasurements?.length ? allMeasurements[allMeasurements.length - 1] : null;

  const weeklySummary =
    weeklyFlags.bodyweightOverdue && weeklyFlags.measurementsOverdue
      ? 'Bodyweight and measurements are 1+ week old'
      : weeklyFlags.bodyweightOverdue
        ? 'Bodyweight is 1+ week old'
        : weeklyFlags.measurementsOverdue
          ? 'Measurements are 1+ week old'
          : 'Up to date';
  const lastLoggedSummary = lastWeighIn ? `${lastWeighIn.bodyweight} lb` : 'No weigh-in yet';

  return (
    <>
      {showWeekly && (
        <CollapsibleCard sectionId="weekly" title="Weekly tracking reminder" summary={weeklySummary}>
          {weeklyFlags.bodyweightOverdue || weeklyFlags.measurementsOverdue ? (
            <WeeklyTrackingReminder
              bodyweightOverdue={weeklyFlags.bodyweightOverdue}
              measurementsOverdue={weeklyFlags.measurementsOverdue}
            />
          ) : (
            <p className="rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-zinc-400">
              Bodyweight and measurements are up to date.
            </p>
          )}
        </CollapsibleCard>
      )}
      {showLastLogged && (
        <CollapsibleCard sectionId="lastLogged" title="Last logged" summary={lastLoggedSummary}>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">Last logged</div>
            <div className="text-sm text-zinc-300">
              <span className="text-zinc-500">Weigh-in </span>
              {lastWeighIn ? (
                <>
                  <span className="text-zinc-200">{fmtDate(lastWeighIn.date, 'MMM d, yyyy')}</span>
                  <span className="text-zinc-600"> · </span>
                  <span className="font-mono text-zinc-100">{lastWeighIn.bodyweight}</span>
                  <span className="text-zinc-500 text-xs"> lb</span>
                </>
              ) : (
                <span className="text-zinc-600">No entries yet</span>
              )}
            </div>
            <div className="text-sm text-zinc-300">
              <span className="text-zinc-500">Measurements </span>
              {lastMeasurement ? (
                <>
                  <span className="text-zinc-200">{fmtDate(lastMeasurement.date, 'MMM d, yyyy')}</span>
                  <span className="text-zinc-600"> · </span>
                  <span className="font-mono text-zinc-100">
                    W {lastMeasurement.waist} · A {lastMeasurement.abdomen} · H {lastMeasurement.hips}
                  </span>
                  <span className="text-zinc-500 text-xs"> in</span>
                </>
              ) : (
                <span className="text-zinc-600">No entries yet</span>
              )}
            </div>
          </div>
        </CollapsibleCard>
      )}
    </>
  );
}

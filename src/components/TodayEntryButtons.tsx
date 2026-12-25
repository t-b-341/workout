'use client';

const SIDE_BY_SIDE =
  'flex-1 min-w-0 h-14 px-1 rounded-2xl bg-zinc-800 border border-zinc-700 text-zinc-100 text-base font-semibold leading-tight';

/** Today's entry points: Check in (mood), Bonk Check-in and Quick Session side by side, then Train (tasks 006, 016, 017), plus a one-line status. */
export function TodayEntryButtons({
  onCheckIn,
  onBonkCheckIn,
  onQuickSession,
  onTrain,
  trainLabel,
  statusLine,
}: {
  onCheckIn: () => void;
  onBonkCheckIn: () => void;
  /** null hides Quick Session (e.g. while today's workout is under way). */
  onQuickSession: (() => void) | null;
  onTrain: () => void;
  /** null hides Train (e.g. when the prescribed workout is hidden in settings). */
  trainLabel: string | null;
  statusLine: string;
}) {
  return (
    <div className="space-y-2" data-testid="today-entry">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCheckIn}
          className={SIDE_BY_SIDE}
        >
          Check in
        </button>
        <button type="button" onClick={onBonkCheckIn} className={SIDE_BY_SIDE}>
          Bonk Check-in
        </button>
        {onQuickSession && (
          <button
            type="button"
            onClick={onQuickSession}
            className={SIDE_BY_SIDE}
          >
            Quick Session
          </button>
        )}
      </div>
      {trainLabel && (
        <button
          type="button"
          onClick={onTrain}
          className="w-full h-14 rounded-2xl bg-amber-500 text-zinc-950 text-base font-semibold"
        >
          {trainLabel}
        </button>
      )}
      <p className="px-1 text-xs text-zinc-500" data-testid="checkin-status">
        {statusLine}
      </p>
    </div>
  );
}

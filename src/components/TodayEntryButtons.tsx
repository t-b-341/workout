'use client';

/** Today's entry points: Check in (mood) and Quick Session side by side, then Train (tasks 006, 016), plus a one-line status. */
export function TodayEntryButtons({
  onCheckIn,
  onQuickSession,
  onTrain,
  trainLabel,
  statusLine,
}: {
  onCheckIn: () => void;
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
          className="flex-1 min-w-0 h-14 rounded-2xl bg-zinc-800 border border-zinc-700 text-zinc-100 text-base font-semibold"
        >
          Check in
        </button>
        {onQuickSession && (
          <button
            type="button"
            onClick={onQuickSession}
            className="flex-1 min-w-0 h-14 rounded-2xl bg-zinc-800 border border-zinc-700 text-zinc-100 text-base font-semibold"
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

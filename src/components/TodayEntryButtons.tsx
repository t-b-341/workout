'use client';

/** Today's two entry points (task 006): Check in (mood) and Train, plus a one-line status. */
export function TodayEntryButtons({
  onCheckIn,
  onTrain,
  trainLabel,
  statusLine,
}: {
  onCheckIn: () => void;
  onTrain: () => void;
  /** null hides Train (e.g. when the prescribed workout is hidden in settings). */
  trainLabel: string | null;
  statusLine: string;
}) {
  return (
    <div className="space-y-2" data-testid="today-entry">
      <button
        type="button"
        onClick={onCheckIn}
        className="w-full h-14 rounded-2xl bg-zinc-800 border border-zinc-700 text-zinc-100 text-base font-semibold"
      >
        Check in
      </button>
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

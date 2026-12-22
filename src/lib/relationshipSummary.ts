import { dayMood, groupByDate, type DayMood } from './mood';
import type { RelationshipCheckin, StressLog } from './types';

export type RelationshipWeeklySummary = {
  weekStart: string;
  weekEnd: string;
  daysLogged: number;
  avgConnectionRating: number | null;
  avgMoodAdjustedConnection: number | null;
  horsemenCount: number;
  repairRate: number | null;
  posNegRatio: number | null;
  lowMoodDays: number;
  highAnxietyDays: number;
};

export type ExportedRelationshipCheckin = RelationshipCheckin & {
  moodContextFlag: boolean;
  moodContextNote: 'low-mood-day' | 'high-anxiety-day' | null;
};

export function relationshipRowSummary(row: RelationshipCheckin | undefined): string {
  if (!row) return 'Not logged';
  return row.connectionRating == null ? 'Logged' : `connection ${row.connectionRating}/5`;
}

function isLowMood(day: DayMood | null): boolean {
  return day != null && day.mood <= 2;
}

function isHighAnxiety(day: DayMood | null): boolean {
  return day?.anxiety != null && day.anxiety >= 4;
}

function withDayMood(checkins: RelationshipCheckin[], checkinLogs: StressLog[]) {
  const byDate = groupByDate(checkinLogs);
  return checkins.map((checkin) => ({
    checkin,
    day: dayMood(byDate.get(checkin.date) ?? [], checkin),
  }));
}

export function exportRelationshipCheckins(
  checkins: RelationshipCheckin[],
  checkinLogs: StressLog[],
): ExportedRelationshipCheckin[] {
  return withDayMood(checkins, checkinLogs).map(({ checkin, day }) => ({
    ...checkin,
    moodContextFlag: isLowMood(day) || isHighAnxiety(day),
    moodContextNote: isLowMood(day)
      ? 'low-mood-day'
      : isHighAnxiety(day)
        ? 'high-anxiety-day'
        : null,
  }));
}

function getMondayOfWeek(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function averageConnection(rows: { checkin: RelationshipCheckin }[]): number | null {
  const ratings = rows
    .map(({ checkin }) => checkin.connectionRating)
    .filter((r): r is number => r != null && r > 0);
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
}

export function buildRelationshipWeeklySummaries(
  checkins: RelationshipCheckin[],
  checkinLogs: StressLog[],
): RelationshipWeeklySummary[] {
  const byWeek = new Map<string, ReturnType<typeof withDayMood>>();
  for (const row of withDayMood(checkins, checkinLogs)) {
    const week = getMondayOfWeek(row.checkin.date);
    const rows = byWeek.get(week) ?? [];
    rows.push(row);
    byWeek.set(week, rows);
  }

  return [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, rows]) => {
      const logs = rows.map((r) => r.checkin);
      const weekEnd = new Date(`${weekStart}T00:00:00`);
      weekEnd.setDate(weekEnd.getDate() + 6);

      const countYes = (...answers: (boolean | null | undefined)[]) =>
        answers.filter(Boolean).length;
      const horsemenCount = logs.reduce(
        (sum, l) => sum + countYes(l.usedCriticism, l.feltContempt, l.wasDefensive, l.stonewalled),
        0,
      );
      const positiveCount = logs.reduce(
        (sum, l) => sum + countYes(l.turnedToward, l.expressedAppreciation, l.physicalAffection),
        0,
      );
      const conflicts = logs.filter((l) => l.hadConflict);
      const repaired = conflicts.filter((l) => l.conflictRepaired === true);

      return {
        weekStart,
        weekEnd: weekEnd.toISOString().slice(0, 10),
        daysLogged: logs.length,
        avgConnectionRating: averageConnection(rows),
        avgMoodAdjustedConnection: averageConnection(
          rows.filter(({ day }) => day != null && !isLowMood(day)),
        ),
        horsemenCount,
        repairRate:
          conflicts.length > 0 ? Math.round((repaired.length / conflicts.length) * 100) : null,
        posNegRatio:
          horsemenCount > 0 ? Math.round((positiveCount / horsemenCount) * 10) / 10 : null,
        lowMoodDays: rows.filter(({ day }) => isLowMood(day)).length,
        highAnxietyDays: rows.filter(({ day }) => isHighAnxiety(day)).length,
      };
    });
}

import { isoWeekStringFromIsoDate } from './time';
import type { RelationshipCheckin, StressLog } from './types';

export type DayMood = {
  mood: number;
  /** Only known for days whose mood came from an older relationship check-in. */
  anxiety: number | null;
};

function averageMood(logs: StressLog[]): number | null {
  const moods = logs.map((l) => l.mood).filter((m) => m != null);
  return moods.length > 0 ? moods.reduce<number>((sum, m) => sum + m, 0) / moods.length : null;
}

/**
 * One day's average mood from its check-ins. Relationship check-ins asked for mood
 * themselves before task 007, so theirs is only read when no check-in has one.
 */
export function dayMood(logs: StressLog[], relationship?: RelationshipCheckin): DayMood | null {
  const mood = averageMood(logs);
  if (mood != null) return { mood, anxiety: null };
  if (relationship?.moodState == null) return null;
  return { mood: relationship.moodState, anxiety: relationship.anxietyLevel ?? null };
}

export function groupByDate(logs: StressLog[]): Map<string, StressLog[]> {
  const byDate = new Map<string, StressLog[]>();
  for (const log of logs) {
    const rows = byDate.get(log.date) ?? [];
    rows.push(log);
    byDate.set(log.date, rows);
  }
  return byDate;
}

/**
 * Weekly averages of the daily averages, newest week first. Older relationship moods are
 * left out: their 5 meant "Elevated", not "Great".
 */
export function buildWeeklyMood(logs: StressLog[]): Array<{ week: string; avgMood: number }> {
  const byWeek = new Map<string, number[]>();
  for (const [date, rows] of groupByDate(logs)) {
    const mood = averageMood(rows);
    if (mood == null) continue;
    const week = isoWeekStringFromIsoDate(date);
    byWeek.set(week, [...(byWeek.get(week) ?? []), mood]);
  }
  return [...byWeek.entries()]
    .map(([week, moods]) => ({ week, avgMood: moods.reduce((a, b) => a + b, 0) / moods.length }))
    .sort((a, b) => b.week.localeCompare(a.week));
}

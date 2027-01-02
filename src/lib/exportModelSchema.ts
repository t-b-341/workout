import type { DirtyRow } from './db';

/**
 * JSON export top-level `schemaVersion` — bump when new top-level export fields or shapes ship
 * (independent of Dexie `SCHEMA_VERSION`).
 *
 * Changelog:
 * - 40: `martial_arts_logs[]` adds giStyle (BJJ) and workedOn[] (BJJ and Wrestling), absent when not logged.
 *   Payload `schemaVersion` is 50.
 * - 39: `steps_logs[]` added, one row per day with a step total. New `cardio_logs[]` rows are never "occupational".
 *   Payload `schemaVersion` is 49.
 * - 38: `martial_arts_logs[]` added, one row per class. Classes are not in `cardio_logs[]` or `session_logs[]`.
 *   Payload `schemaVersion` is 48.
 * - 37: `sleep_time_logs[]` added, one row per wake-up day with a sleep or wake time. When both are in, that day's later
 *   check-ins and readiness take their sleepHours from them. Payload `schemaVersion` is 47.
 * - 36: `stress_logs[]` adds mentalQuickness, null when not logged. Its `rating` (stress) is null on check-ins that didn't
 *   ask for stress, and so are `stress_daily_summaries[]` avgRating, minRating and maxRating on days with no rating.
 *   Payload `schemaVersion` is 46.
 * - 35: `stress_logs[]` adds anxiety and hunger, null when not logged. High-anxiety days use the check-in's anxiety.
 *   Payload `schemaVersion` is 45.
 * - 34: `kids_day_logs[]` added, one row per answered day. `stress_daily_summaries[].kidsDay` uses the same answer.
 *   Payload `schemaVersion` is 44.
 * - 33: `bonk_drinks[]` added. Payload `schemaVersion` is 43.
 * - 32: `bonk_checkins[]` added. Payload `schemaVersion` is 42.
 * - 31: `day_notes[]` added. New relationship check-ins no longer carry
 *   `moodState` / `anxietyLevel`, and `connectionRating` is absent when skipped. Payload
 *   `schemaVersion` is 41.
 * - 29: `recovery_scores[]` records each day's recovery composite. A missing pillar is null,
 *   not a placeholder 60. `compositeScore` and `band` are null when fewer than two of sleep,
 *   readiness, hydration, and nutrition are logged. The dump's payload `schemaVersion`
 *   (`FULL_LOCAL_EXPORT_SCHEMA_VERSION` in `exportLocalDump.ts`) is 39 for this shape.
 * - 30: `stress_logs[]` (general check-in) adds mood, energy, focus, irritability, schoolLoad, sleepHours, tags; `readiness_logs[]`
 *   adds painSite. All are null when not logged. Payload `schemaVersion` is 40.
 */
export const EXPORT_SCHEMA_VERSION = 40;
import {
  NUTRITION_DAY_TYPES,
  SESSION_LABEL_TYPES,
  SET_INTENTS,
} from './types';
import {
  PROGRAM_TARGET_METRICS,
  PROGRAM_TARGET_UNITS,
  type SummaryProgramTarget,
} from './programExportTargets';

export type { SummaryProgramTarget } from './programExportTargets';
export type { MesoAnalysisReport } from './mesoAnalysis';

export type ExportedFitnessGoal = {
  id: string;
  text: string;
  category: 'long-term' | 'current';
  metric: string | null;
  target: number | null;
  unit: string | null;
  direction: 'above' | 'below' | 'exact' | null;
};

export type LiftingGoalSnapshot = {
  goalId: string;
  label: string;
  liftId: string;
  targetValue: number;
  targetReps: number | null;
  currentValue: number;
  pct: number;
  lbsToGo: number | null;
  repsToGo: number | null;
  done: boolean;
  type: 'main' | 'accessory';
};

export type ExportSummary = {
  exportedAt: string;
  dateRange: { start: string | null; end: string | null };
  sessionCount: number;
  /** Sessions with zero set_logs (excluded from sessionCount and meso aggregates). */
  ghostSessions: Array<{ sessionId: string; date: string; templateId: string }>;
  totalSets: number;
  totalVolumeLbReps: number;
  prFlags: Array<{
    liftId: string;
    liftName: string;
    weight: number;
    reps: number;
    date: string;
    sessionId: string;
    prType: '1rm' | 'rep_pr' | 'volume_pr';
  }>;
  activePhaseName: 'accumulation' | 'deload' | null;
  activePhaseWeek: number | null;
  /** Canonical training targets / notes bundled with computed summary stats (see `programExportTargets.ts`). */
  programTargets: SummaryProgramTarget[];
  /** Mesocycle window chosen at export for mesoAnalysis (optional). */
  mesoStartDate: string | null;
  mesoEndDate: string | null;
};

const joinEnums = (arr: readonly string[]) => arr.join(' | ');

type SchemaEntry = { fields: Record<string, string> };

function dirtyRowFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      table: 'string (sync table name)',
      rowId: 'string',
      op: '"upsert" | "delete"',
      enqueuedAt: 'number (ms)',
    },
  };
}

function exportedGoalFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      text: 'string',
      category: '"long-term" | "current"',
      metric: 'string | null',
      target: 'number | null',
      unit: 'string | null',
      direction: '"above" | "below" | "exact" | null',
    },
  };
}

function summarySchema(): SchemaEntry {
  return {
    fields: {
      exportedAt: 'string (ISO-8601)',
      'dateRange.start': 'YYYY-MM-DD | null',
      'dateRange.end': 'YYYY-MM-DD | null',
      sessionCount: 'number',
      'ghostSessions[].sessionId': 'string',
      'ghostSessions[].date': 'YYYY-MM-DD',
      'ghostSessions[].templateId': 'TemplateId',
      totalSets: 'number',
      totalVolumeLbReps: 'number',
      'prFlags[].liftId': 'string',
      'prFlags[].liftName': 'string',
      'prFlags[].weight': 'number',
      'prFlags[].reps': 'number',
      'prFlags[].date': 'YYYY-MM-DD',
      'prFlags[].sessionId': 'string',
      'prFlags[].prType': joinEnums(['1rm', 'rep_pr', 'volume_pr']),
      activePhaseName: `${joinEnums(['accumulation', 'deload'])} | null`,
      activePhaseWeek: 'number | null',
      'programTargets[].id': 'string',
      'programTargets[].label': 'string',
      'programTargets[].text': 'string (derived for humans)',
      'programTargets[].metric': joinEnums(PROGRAM_TARGET_METRICS),
      'programTargets[].targetValue': 'number | null',
      'programTargets[].targetReps': 'number | null',
      'programTargets[].targetSets': 'number | null',
      'programTargets[].currentValue': 'number | null',
      'programTargets[].currentValueSource': '"manual" | "computed" | null',
      'programTargets[].unit': joinEnums(PROGRAM_TARGET_UNITS),
      'programTargets[].liftId': 'string | null (lifts[].id)',
      mesoStartDate: 'YYYY-MM-DD | null',
      mesoEndDate: 'YYYY-MM-DD | null',
    },
  };
}

function mesoAnalysisFields(): SchemaEntry {
  return {
    fields: {
      generatedAt: 'ISO-8601',
      windowStart: 'YYYY-MM-DD',
      windowEnd: 'YYYY-MM-DD',
      volumeProgression: 'array | null',
      'volumeProgression[].primaryTemplateId': 'TemplateId | null (template used for load trend / loadDelta)',
      targetDeltas: 'array | null',
      completionRates: 'array | null',
      intentBreakdown: 'object | null',
      nutritionAdherence: 'object | null',
      bodyweightTrend: 'object | null',
      bodyMeasurementDelta: 'object | null',
      'bodyMeasurementDelta.protocolConsistent': 'boolean',
      'bodyMeasurementDelta.protocol': 'string | null',
      'bodyMeasurementDelta.measurementCount': 'number',
      'bodyMeasurementDelta.firstDate': 'YYYY-MM-DD | null',
      'bodyMeasurementDelta.lastDate': 'YYYY-MM-DD | null',
      'bodyMeasurementDelta.waistDeltaIn': 'number | null',
      'bodyMeasurementDelta.abdomenDeltaIn': 'number | null',
      'bodyMeasurementDelta.hipsDeltaIn': 'number | null',
      'bodyMeasurementDelta.reliabilityNote': 'string | null',
      wellnessCorrelations: 'object | null',
      'wellnessCorrelations.lowSleepQualitySessionCompletion': '{ sessions, avgCompletionPct }',
      'wellnessCorrelations.highSleepQualitySessionCompletion': '{ sessions, avgCompletionPct }',
      'wellnessCorrelations.highStressSessionCompletion': '{ sessions, avgCompletionPct }',
      'wellnessCorrelations.highMotivationSessionCompletion':
        '{ sessions, avgCompletionPct } (readiness motivation ≥ 4 same session)',
      'wellnessCorrelations.lowMotivationSessionCompletion':
        '{ sessions, avgCompletionPct } (readiness motivation ≤ 2 same session)',
      'injuryFlags[].date': 'YYYY-MM-DD',
      'injuryFlags[].sessionId': 'string',
      'injuryFlags[].sessionType': 'string',
      'injuryFlags[].flag': '"injury_episode" | "abbreviated" | "note_keyword" | "high_skip_rate"',
      'injuryFlags[].affectedSite': 'string | null',
      'injuryFlags[].liftId': 'string | null',
      'injuryFlags[].liftName': 'string | null',
      'injuryFlags[].detail': 'string',
      mindfulnessAdherence: 'object | null',
      repRangeCompliance: 'array | null',
      'repRangeCompliance[].templateId': 'TemplateId',
      'repRangeCompliance[].liftId': 'string',
      'repRangeCompliance[].liftName': 'string',
      'repRangeCompliance[].prescribedMin': 'number',
      'repRangeCompliance[].prescribedMax': 'number',
      'repRangeCompliance[].avgActualReps': 'number',
      'repRangeCompliance[].compliancePct': 'number (working sets within prescription rep range)',
      'repRangeCompliance[].belowRangeSets': 'number',
      'repRangeCompliance[].aboveRangeSets': 'number',
      'repRangeCompliance[].note': 'string | null',
      prescriptionDivergence: 'array | null',
      'prescriptionDivergence[].liftId': 'string',
      'prescriptionDivergence[].liftName': 'string',
      'prescriptionDivergence[].prescribedWeight': 'number (lb, mean across working sets in full export)',
      'prescriptionDivergence[].avgActualWeight': 'number',
      'prescriptionDivergence[].divergenceLb': 'number',
      'prescriptionDivergence[].divergencePct': 'number',
      'prescriptionDivergence[].direction': '"over" | "under"',
      'prescriptionDivergence[].sessionsLogged': 'number',
      'prescriptionDivergence[].suggestPrescriptionUpdate': 'boolean',
      liftRecommendations: 'array | null',
      sectionNullNotes: 'Record<section, string> | undefined',
    },
  };
}

function liftFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      name: 'string',
      equipment: 'Equipment enum',
      loadUnit: 'LoadUnit enum',
      repUnit: 'RepUnit enum',
      increment: 'number',
      loadScale: '"normal" | "inverse" | undefined (defaults to "normal")',
      notes: 'string | undefined',
      muscleGroups: 'MuscleGroup[] | undefined',
      pattern: 'MovementPattern | undefined',
    },
  };
}

function templateFields(): SchemaEntry {
  return {
    fields: {
      id: 'TemplateId',
      name: 'string',
      dayOfWeek: 'number (0 Sun … 6 Sat)',
      group: '"upper" | "lower"',
      intensity: '"heavy" | "light" | "moderate"',
    },
  };
}

function prescriptionFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      templateId: 'TemplateId',
      liftId: 'string',
      order: 'number',
      weight: 'number',
      sets: 'number',
      repMin: 'number',
      repMax: 'number',
      increment: 'number | undefined',
      perSide: 'boolean | undefined',
      tempo: 'string | undefined',
      notes: 'string | undefined',
    },
  };
}

function sessionLogFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      templateId: 'TemplateId',
      mode: '"standard" | "light" | "skip"',
      deload: 'boolean',
      sessionType: joinEnums(SESSION_LABEL_TYPES),
      reason: 'string | undefined',
      watchFlags: 'WatchFlag[]',
      notes: 'string | undefined',
      startedAt: 'ISO timestamp | undefined',
      completedAt: 'ISO timestamp | undefined',
      workoutPausedAccumMs: 'number | undefined',
      workoutPausedAt: 'ISO timestamp | undefined',
      effortScale: '-1 | 0 | 1 | undefined',
      readinessCompletedAt: 'ISO timestamp | undefined',
      tags: 'SessionStrategyTagId[] | undefined',
      sessionStatus:
        '"completed" | "skipped" | "partial" | "ghost" | undefined (derived at export; persisted when skipped)',
      mesoBoundary: '"start" | "end" | null (export-only marker from selected mesocycle window)',
    },
  };
}

function setLogFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      sessionLogId: 'string',
      date: 'YYYY-MM-DD (export denormalized from parent SessionLog)',
      intent: joinEnums(SET_INTENTS),
      liftId: 'string',
      prescriptionId: 'string',
      setIndex: 'number',
      weight: 'number (lb)',
      reps: 'number',
      rir: 'number | undefined',
      rpe: 'number 1–10 | null (export-normalized; omitted or null when unknown)',
      status: '"completed" | "reduced" | "skipped" | "substituted"',
      substituteLiftId: 'string | undefined',
      reason: 'string | undefined',
      side: '"L" | "R" | undefined',
      loggedAt: 'ISO timestamp | undefined',
      speedMph: 'number | undefined',
      gradePct: 'number | undefined',
    },
  };
}

function cardioFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      sessionLogId: 'string | undefined',
      date: 'YYYY-MM-DD',
      type: '"liss" | "intervals"',
      durationMin: 'number',
      startedAt: 'ISO | undefined',
      endedAt: 'ISO | undefined',
      speedMph: 'number | undefined',
      gradePct: 'number | undefined',
      avgHr: 'number | undefined',
      peakHr: 'number | undefined',
      notes: 'string | undefined',
    },
  };
}

function bodyweightFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      isoWeek: 'string',
      bodyweight: 'number',
    },
  };
}

function bodyMeasurementFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      waist: 'number',
      abdomen: 'number',
      hips: 'number',
      protocol: 'string | null | undefined',
      timeOfDay: '"morning" | "afternoon" | "evening" | null | undefined',
    },
  };
}

function readinessFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      sessionLogId: 'string',
      date: 'YYYY-MM-DD',
      sleepHours: 'number',
      sleepInterruptions: 'number | undefined',
      soreness: 'number',
      motivation: 'number',
      hrvRmssd: 'number | undefined',
      hrvMeasuredMin: 'number | undefined',
      hrvSkipped: 'boolean | undefined',
      bodyweight: 'number | undefined',
      mindfulnessMinutes: 'number | undefined (legacy)',
      createdAt: 'ISO timestamp',
      painSite: 'injury site key | null (pain reported before session)',
    },
  };
}

function nutritionFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      dayType: joinEnums(NUTRITION_DAY_TYPES),
      caloriesTarget: 'number',
      caloriesActual: 'number',
      proteinTargetG: 'number',
      proteinActualG: 'number',
      carbsTargetG: 'number',
      carbsActualG: 'number',
      fatTargetG: 'number',
      fatActualG: 'number',
      mealsLoggedCount: 'number',
      mealTimestamps: 'ISO timestamp[] | undefined',
    },
  };
}

function hydrationFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      waterTargetMl: 'number',
      waterActualMl: 'number',
      electrolytes: 'boolean',
      urineColor: '1–8 | undefined',
    },
  };
}

function recoveryScoreFields(): SchemaEntry {
  return {
    fields: {
      date: 'YYYY-MM-DD',
      sleepScore: 'number | null (null when that day has no sleep log)',
      hydrationScore: 'number | null (null when the previous day has no hydration log)',
      nutritionScore: 'number | null (null when the previous day has no nutrition log)',
      readinessScore: 'number | null (null when that day has no readiness log)',
      stressScore: 'number | omitted (included when that day has a stress rating)',
      mindfulnessScore: 'number | omitted (included when that day has mindfulness)',
      compositeScore:
        'number | null (null when fewer than two of sleep, readiness, hydration, nutrition are logged)',
      band: '"push" | "normal" | "conservative" | "recovery" | null',
      'present[]': '"sleep" | "hydration" | "nutrition" | "readiness"',
      'missing[]': '"sleep" | "hydration" | "nutrition" | "readiness"',
    },
  };
}

function sleepFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      sleepHours: 'number',
      sleepQuality: '1–5',
      sleepOnsetLatencyMin: 'number | undefined',
      wakeCount: 'number | undefined',
    },
  };
}

function stressFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      loggedAt: 'ISO timestamp',
      rating: '1–5 | null (stress: 1 = calm, 5 = very stressed; null when not asked)',
      comment: 'string | undefined',
      kidsDay: 'boolean | undefined',
      mood: '1–5 | null (1 = low, 5 = great)',
      energy: '1–5 | null (1 = drained, 5 = charged)',
      focus: '1–5 | null (1 = scattered, 5 = locked in)',
      mentalQuickness: '1–5 | null (1 = sluggish, 5 = quick and smooth)',
      irritability: '1–5 | null (1 = not at all, 5 = very)',
      anxiety: '1–5 | null (1 = calm, 5 = very anxious)',
      hunger: '1–5 | null (1 = not hungry, 5 = very hungry)',
      schoolLoad: '0–3 | null (0 = none, 3 = heavy)',
      sleepHours: 'number | null',
      tags: 'string[] | null',
    },
  };
}

function dayNoteFields(): SchemaEntry {
  return {
    fields: { id: 'string', date: 'YYYY-MM-DD', text: 'string', updatedAt: 'ISO timestamp' },
  };
}

function bonkCheckinFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD (the day it is about; before 5am defaults to the day before)',
      loggedAt: 'ISO timestamp',
      desire: '1–5 (desire to drink; 1 = none, 5 = very strong)',
      drank: 'boolean (any alcohol since the previous entry; days with no entry are unknown, not alcohol-free)',
      drinks: 'number | absent (standard drinks; only when drank)',
      lastDrinkAt: 'ISO timestamp | absent',
      helped: 'string[] | absent (what helped not drink)',
      context: 'string[] | absent (what was going on)',
      note: 'string | absent',
    },
  };
}

function martialArtsFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      discipline: '"wrestling" | "judo" | "bjj" | "mma" | "muay_thai" | "boxing" | "striking"',
      durationMin: 'number (not counted as cardio)',
      notes: 'string | undefined',
      giStyle: '"gi" | "nogi" | undefined (BJJ only; classes before this field have none)',
      'workedOn[].name': 'string (BJJ position or wrestling technique, as shown; some are typed in by the user)',
      'workedOn[].types': 'string[] (BJJ technique types from that position, e.g. "Sweeps"; empty for wrestling or when not picked)',
      loggedAt: 'ISO timestamp of the entry, not of the class',
    },
  };
}

function bonkDrinkFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD (the day it counts toward; before 5am is the day before)',
      loggedAt: 'ISO timestamp (one row = one drink; also counted in bonk_checkins[].drinks, so do not add the two)',
    },
  };
}

function stoicCheckinFields(): SchemaEntry {
  return {
    fields: {
      id: 'string (stoic-YYYY-MM-DD)',
      userId: 'string',
      date: 'YYYY-MM-DD',
      tension: 'string',
      withinControl: 'string',
      intention: 'string',
      updatedAt: 'ISO timestamp',
    },
  };
}

function cbtThoughtRecordFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      userId: 'string',
      date: 'YYYY-MM-DD',
      createdAt: 'ISO timestamp',
      situation: 'string',
      automaticThought: 'string',
      emotion: 'string',
      emotionIntensity: '1–10',
      evidence: 'string',
      alternativeThought: 'string',
      stressLogId: 'string | null | undefined',
      updatedAt: 'ISO timestamp',
    },
  };
}

function mindfulnessFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      loggedAt: 'ISO timestamp',
      durationMin: 'number | undefined',
    },
  };
}

function injuryFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      siteKey: 'string',
      kind: '"acute" | "chronic"',
      notes: 'string | undefined',
      startedAt: 'ISO timestamp',
      endedAt: 'ISO timestamp | undefined',
    },
  };
}

function bodyReadinessFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      date: 'YYYY-MM-DD',
      score: '1–5',
    },
  };
}

function hrvLogsExportFields(): SchemaEntry {
  return {
    fields: {
      date: 'YYYY-MM-DD',
      hrvMs: 'number (RMSSD)',
      source: '"manual" | "device"',
      notes: 'string | null',
    },
  };
}

function workdayLogsExportFields(): SchemaEntry {
  return {
    fields: {
      date: 'YYYY-MM-DD',
      shift: '"am" | "pm" | "double" | "off" | "sunday"',
      durationHr: 'number',
      updatedAt: 'ISO-8601',
    },
  };
}

function kidsDayLogsExportFields(): SchemaEntry {
  return {
    fields: {
      date: 'YYYY-MM-DD',
      kidsDay: 'boolean (days without an answer have no row)',
      updatedAt: 'ISO-8601',
    },
  };
}

function stepsLogsExportFields(): SchemaEntry {
  return {
    fields: {
      date: 'YYYY-MM-DD',
      steps: 'number, typed in by hand (not counted as cardio)',
      updatedAt: 'ISO-8601',
    },
  };
}

function sleepTimeLogsExportFields(): SchemaEntry {
  return {
    fields: {
      date: 'YYYY-MM-DD (the wake-up day)',
      sleepAt: 'YYYY-MM-DDTHH:mm local time, estimate | null',
      wakeAt: 'YYYY-MM-DDTHH:mm local time | null',
      sleepHours: 'number | null (null until both times are logged)',
      updatedAt: 'ISO-8601',
    },
  };
}

function supplementLogsExportFields(): SchemaEntry {
  return {
    fields: {
      date: 'YYYY-MM-DD',
      zma: 'boolean',
      d3k2: 'boolean',
      multi: 'boolean',
      creatine: 'boolean',
      allTaken: 'boolean',
      updatedAt: 'ISO-8601',
    },
  };
}

function userGoalsFields(): SchemaEntry {
  return {
    fields: {
      id: 'string',
      liftId: 'string',
      label: 'string',
      metric: '"1rm" | "working_set" | "reps"',
      targetValue: 'number',
      targetReps: 'number | null',
      deadline: 'YYYY-MM-DD | null',
      createdAt: 'ISO-8601',
      achievedAt: 'ISO-8601 | null',
      baselineValue: 'number',
      active: 'boolean',
      updatedAt: 'ISO-8601',
    },
  };
}

function mesocycleExportFields(): SchemaEntry {
  return {
    fields: {
      name: 'string (e.g. Meso 1)',
      anchorDate: 'YYYY-MM-DD (Monday of Meso 1 · Week 1)',
      accumulationWeeks: 'number',
      deloadWeeks: 'number',
      currentWeek: 'number (1-based within block)',
      'weekByWeek[].week': 'number',
      'weekByWeek[].type': '"accumulation" | "deload"',
      'weekByWeek[].dateStart': 'YYYY-MM-DD',
      'weekByWeek[].dateEnd': 'YYYY-MM-DD',
      'weekByWeek[].status': '"completed" | "current" | "upcoming"',
      'weekByWeek[].volumeLbReps': 'number | null',
      'weekByWeek[].avgRpe': 'number | null',
      'weekByWeek[].avgHrvMs': 'number | null',
      'weekByWeek[].sessionsDone': 'number | null',
      'weekByWeek[].sessionsTotal': 'number | null',
      'weekByWeek[].prCount': 'number | null',
      'weekByWeek[].avgSoreness': 'number | null',
      'weekByWeek[].shortPct': 'number | null (0–100)',
      'lengthRecommendation.suggestedAccumWeeks': 'number',
      'lengthRecommendation.suggestedDeloadWeeks': 'number',
      'lengthRecommendation.action': '"shorten" | "extend" | "maintain"',
      'lengthRecommendation.rationale': 'string',
      'lengthRecommendation.signals.soreness': 'number (1–5 mean)',
      'lengthRecommendation.signals.motivation': 'number (1–5 mean)',
      'lengthRecommendation.signals.modifiedSetsPct': 'number (0–100)',
    },
  };
}

/** Top-level `schema` object in workout JSON exports (`fields` maps match `types.ts` + exporters). */
export function buildExportSchemaDocumentation(): Record<string, SchemaEntry> {
  return {
    lifts: liftFields(),
    templates: templateFields(),
    prescriptions: prescriptionFields(),
    session_logs: sessionLogFields(),
    set_logs: setLogFields(),
    cardio_logs: cardioFields(),
    bodyweight_logs: bodyweightFields(),
    body_measurement_logs: bodyMeasurementFields(),
    readiness_logs: readinessFields(),
    nutrition_logs: nutritionFields(),
    hydration_logs: hydrationFields(),
    sleep_logs: sleepFields(),
    recovery_scores: recoveryScoreFields(),
    stress_logs: stressFields(),
    day_notes: dayNoteFields(),
    bonk_checkins: bonkCheckinFields(),
    bonk_drinks: bonkDrinkFields(),
    martial_arts_logs: martialArtsFields(),
    cbt_thought_records: cbtThoughtRecordFields(),
    stoic_checkins: stoicCheckinFields(),
    mindfulness_logs: mindfulnessFields(),
    injury_episodes: injuryFields(),
    body_readiness_logs: bodyReadinessFields(),
    fitness_goals: exportedGoalFields(),
    summary: summarySchema(),
    mesoAnalysis: mesoAnalysisFields(),
    mesocycle: mesocycleExportFields(),
    hrv_logs: hrvLogsExportFields(),
    workday_logs: workdayLogsExportFields(),
    kids_day_logs: kidsDayLogsExportFields(),
    sleep_time_logs: sleepTimeLogsExportFields(),
    steps_logs: stepsLogsExportFields(),
    supplement_logs: supplementLogsExportFields(),
    user_goals: userGoalsFields(),
    dirty: dirtyRowFields(),
  };
}

/** Compile-time tether: referenced so refactors rename `DirtyRow` together with exporters. */
export function _dirtyRowTyping(row?: DirtyRow): void {
  void row;
}

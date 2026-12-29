'use client';

import Dexie, { type Table } from 'dexie';
import type {
  BodyMeasurementLog,
  BodyReadinessLog,
  BodyweightLog,
  CardioLog,
  HydrationLog,
  InjuryEpisode,
  Lift,
  MindfulnessLog,
  MuscleGroup,
  NutritionLog,
  Prescription,
  ReadinessLog,
  SessionLog,
  SessionTemplate,
  SetLog,
  SleepLog,
  CbtThoughtRecord,
  StoicCheckin,
  StoicMoment,
  StressLog,
  SupplementLog,
  BonkCheckin,
  BonkDrink,
  MartialArtsLog,
  CaffeineLog,
  OralHealthLog,
  PullupLog,
  TrainingChecklistItem,
  UserGoal,
  PhaseGoal,
  BlockTemplate,
  RelationshipCheckin,
  NamedMesocycle,
  Complex,
  QuickLoadout,
  OverwhelmEpisode,
  DayNote,
  QueuedWorkout,
  UserSetting,
} from './types';
import { LEGACY_DAY_NOTES_META_PREFIX, legacyDayNotesFromMeta } from './dayNotesMigration';
import { carriedSettingsFromMeta, currentDeviceKind, isSyncedSettingKey } from './settingsCarry';

export type DirtyRow = {
  id: string;
  table:
    | 'templates'
    | 'prescriptions'
    | 'phase_goals'
    | 'block_templates'
    | 'relationship_checkins'
    | 'session_logs'
    | 'set_logs'
    | 'cardio_logs'
    | 'bodyweight_logs'
    | 'body_measurement_logs'
    | 'readiness_logs'
    | 'nutrition_logs'
    | 'hydration_logs'
    | 'sleep_logs'
    | 'stress_logs'
    | 'cbt_thought_records'
    | 'stoic_checkins'
    | 'stoic_moments'
    | 'mindfulness_logs'
    | 'injury_episodes'
    | 'body_readiness_logs'
    | 'supplement_logs'
    | 'caffeine_logs'
    | 'pullup_logs'
    | 'oral_health_logs'
    | 'training_checklist'
    | 'user_goals'
    | 'named_mesocycles'
    | 'complexes'
    | 'quick_loadouts'
    | 'overwhelm_episodes'
    | 'day_notes'
    | 'workout_queue'
    | 'bonk_checkins'
    | 'bonk_drinks'
    | 'martial_arts_logs'
    | 'user_settings';
  rowId: string;
  op: 'upsert' | 'delete';
  /** Server time when last enqueued (for ordering). */
  enqueuedAt: number;
};

export class WorkoutDB extends Dexie {
  lifts!: Table<Lift, string>;
  templates!: Table<SessionTemplate, string>;
  prescriptions!: Table<Prescription, string>;
  session_logs!: Table<SessionLog, string>;
  set_logs!: Table<SetLog, string>;
  cardio_logs!: Table<CardioLog, string>;
  bodyweight_logs!: Table<BodyweightLog, string>;
  body_measurement_logs!: Table<BodyMeasurementLog, string>;
  readiness_logs!: Table<ReadinessLog, string>;
  nutrition_logs!: Table<NutritionLog, string>;
  hydration_logs!: Table<HydrationLog, string>;
  sleep_logs!: Table<SleepLog, string>;
  stress_logs!: Table<StressLog, string>;
  cbt_thought_records!: Table<CbtThoughtRecord, string>;
  stoic_checkins!: Table<StoicCheckin, string>;
  stoic_moments!: Table<StoicMoment, string>;
  mindfulness_logs!: Table<MindfulnessLog, string>;
  injury_episodes!: Table<InjuryEpisode, string>;
  body_readiness_logs!: Table<BodyReadinessLog, string>;
  supplement_logs!: Table<SupplementLog, string>;
  caffeine_logs!: Table<CaffeineLog, string>;
  pullup_logs!: Table<PullupLog, string>;
  oral_health_logs!: Table<OralHealthLog, string>;
  training_checklist!: Table<TrainingChecklistItem, string>;
  user_goals!: Table<UserGoal, string>;
  phase_goals!: Table<PhaseGoal, string>;
  block_templates!: Table<BlockTemplate, string>;
  relationship_checkins!: Table<RelationshipCheckin, string>;
  named_mesocycles!: Table<NamedMesocycle, string>;
  complexes!: Table<Complex, string>;
  quick_loadouts!: Table<QuickLoadout, string>;
  overwhelm_episodes!: Table<OverwhelmEpisode, string>;
  day_notes!: Table<DayNote, string>;
  workout_queue!: Table<QueuedWorkout, string>;
  bonk_checkins!: Table<BonkCheckin, string>;
  bonk_drinks!: Table<BonkDrink, string>;
  martial_arts_logs!: Table<MartialArtsLog, string>;
  user_settings!: Table<UserSetting, string>;
  dirty!: Table<DirtyRow, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(name: string) {
    if (name === 'workout' || !name.startsWith('workout-')) {
      throw new Error(
        `WorkoutDB requires a user-scoped name (workout-<userId>), got "${name}"`,
      );
    }
    super(name);

    // v1 — original schema. NEVER edit a previously released version block.
    this.version(1).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });

    // v2 — add readiness_logs table. Adding non-indexed fields (startedAt on
    // session_logs, loggedAt on set_logs, muscleGroups/pattern on lifts) does
    // not require a Dexie version bump — Dexie stores arbitrary JSON.
    this.version(2).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });

    // v3 — add recovery-supporting daily signal logs.
    this.version(3).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });

    // v4 — add weekly body measurements (waist/abdomen/hips).
    this.version(4).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });

    // v5 — add daily stress tracking.
    this.version(5).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });

    // v6 — injury episodes + daily body readiness (injury-aware training).
    this.version(6).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });

    // v7 — no-op bridge (keeps upgrade chain sequential between v6 and v8).
    this.version(7).stores({});

    // v8 — stress check-ins: timestamp + single 1–5 rating; multiple rows per day.
    this.version(8).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    }).upgrade(async (tx) => {
      const t = tx.table('stress_logs');
      const rows = await t.toArray();
      await t.clear();
      const clampR = (n: number): 1 | 2 | 3 | 4 | 5 =>
        Math.min(5, Math.max(1, Math.round(n))) as 1 | 2 | 3 | 4 | 5;
      for (const raw of rows) {
        const r = raw as Record<string, unknown>;
        if (r.loggedAt && r.rating != null) {
          await t.put(raw);
          continue;
        }
        const date = String(r.date ?? '');
        const idBase = String(r.id ?? `stress-${date}`);
        const sod = r.startOfDay;
        const mid = r.midDay;
        const eod = r.endOfDay;
        if (
          typeof sod === 'number' &&
          typeof mid === 'number' &&
          typeof eod === 'number'
        ) {
          const slots: Array<{ id: string; loggedAt: string; rating: number }> = [
            { id: `${idBase}-sod`, loggedAt: `${date}T08:00:00.000Z`, rating: sod },
            { id: `${idBase}-mid`, loggedAt: `${date}T14:00:00.000Z`, rating: mid },
            { id: `${idBase}-eod`, loggedAt: `${date}T20:00:00.000Z`, rating: eod },
          ];
          for (const s of slots) {
            await t.put({
              id: s.id,
              date,
              loggedAt: s.loggedAt,
              rating: clampR(s.rating),
            });
          }
        }
      }
    });
    // v9 — mindfulness: timestamped entries (duration 1–60 min optional); migrate from readiness + clear pending meta.
    this.version(9).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    }).upgrade(async (tx) => {
      const mtable = tx.table('mindfulness_logs');
      const rtable = tx.table('readiness_logs');
      const rows = await rtable.toArray();
      for (const r of rows) {
        const mm = (r as { mindfulnessMinutes?: number }).mindfulnessMinutes;
        if (mm == null || mm <= 0 || !Number.isFinite(mm)) continue;
        const dur = Math.min(60, Math.max(1, Math.round(mm)));
        const rid = (r as { id: string }).id;
        const date = (r as { date: string }).date;
        const createdAt = (r as { createdAt: string }).createdAt;
        await mtable.put({
          id: `mindfulness-migrate-${rid}`,
          date,
          loggedAt: createdAt,
          durationMin: dur,
        });
      }

      const metat = tx.table('meta');
      const metaRows = await metat.toArray();
      for (const row of metaRows) {
        if (String(row.key).startsWith('mindfulness:pending:')) {
          await metat.delete(row.key);
        }
      }
    });

    // v10 — set intent, session label type, nutrition day type (optional JSON fields;
    // stores match v9; upgrade backfills defaults for analysis + export).
    this.version(10).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    }).upgrade(async (tx) => {
      const intentOk = new Set(['warmup', 'working', 'backoff', 'max_test', 'skipped']);
      const stOk = new Set(['accumulation', 'deload', 'pr_test', 'abbreviated', 'standard']);

      const setT = tx.table('set_logs');
      for (const row of await setT.toArray()) {
        const r = row as { id: string; intent?: string };
        if (r.intent == null || !intentOk.has(r.intent)) {
          await setT.update(r.id, { intent: 'working' });
        }
      }

      const sessT = tx.table('session_logs');
      for (const row of await sessT.toArray()) {
        const r = row as { id: string; sessionType?: string };
        if (r.sessionType == null || !stOk.has(r.sessionType)) {
          await sessT.update(r.id, { sessionType: 'standard' });
        }
      }

      const dayOk = new Set(['training', 'rest', 'liss']);
      const sessions = await sessT.toArray() as Array<{
        date: string;
        completedAt?: string;
        mode: string;
      }>;
      const nutT = tx.table('nutrition_logs');
      for (const row of await nutT.toArray()) {
        const r = row as { id: string; date: string; dayType?: string };
        if (r.dayType != null && dayOk.has(r.dayType)) continue;
        let dayType: 'training' | 'rest' = 'rest';
        const sess = sessions.find(
          (s) =>
            s.date === r.date
            && Boolean(s.completedAt)
            && s.mode !== 'skip',
        );
        if (sess) dayType = 'training';
        await nutT.update(r.id, { dayType });
      }
    });
    // v11 — SCHEMA_VERSION bump; backfill fitness goal goal-weight-200 structured fields when missing.
    this.version(11).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    }).upgrade(async (tx) => {
      const meta = tx.table('meta');
      const row = await meta.get('fitness:goals');
      const val = row?.value;
      if (!Array.isArray(val)) return;

      let changed = false;
      const next = val.map((entry: Record<string, unknown>) => {
        if (entry.id !== 'goal-weight-200') return entry;
        const hasMetric =
          typeof entry.metric === 'string'
          && entry.metric.trim().length > 0
          && typeof entry.target === 'number'
          && Number.isFinite(entry.target)
          && typeof entry.unit === 'string'
          && entry.unit.trim().length > 0
          && (entry.direction === 'above' ||
            entry.direction === 'below' ||
            entry.direction === 'exact');
        if (hasMetric) return entry;
        changed = true;
        return {
          ...entry,
          metric: typeof entry.metric === 'string' && entry.metric.trim() ? entry.metric : 'bodyweight',
          target:
            typeof entry.target === 'number' && Number.isFinite(entry.target) ? entry.target : 200,
          unit: typeof entry.unit === 'string' && entry.unit.trim() ? entry.unit : 'lb',
          direction:
            entry.direction === 'above' ||
            entry.direction === 'below' ||
            entry.direction === 'exact'
              ? entry.direction
              : 'below',
        };
      });

      if (changed) {
        await meta.put({ key: 'fitness:goals', value: next });
      }
    });
    // v12 — SCHEMA_VERSION bump only (structured programTargets + fitness goal numerics shipped in exports).
    this.version(12).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v13 — lift loadScale metadata: default "normal", with p1_assisted = "inverse".
    this.version(13).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    }).upgrade(async (tx) => {
      const lifts = tx.table('lifts');
      const rows = await lifts.toArray();
      for (const row of rows) {
        const lift = row as Record<string, unknown>;
        const id = String(lift.id ?? '');
        const desired = id === 'p1_assisted' ? 'inverse' : 'normal';
        if (lift.loadScale === desired) continue;
        await lifts.update(id, { loadScale: desired });
      }
    });
    // v14 — SCHEMA_VERSION bump (mesoAnalysis export + summary meso window fields).
    this.version(14).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v15 — SCHEMA_VERSION bump (workday + supplement meta snapshots in export).
    this.version(15).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v16 — supplement_logs Dexie table + migrate legacy meta rows.
    this.version(16).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      supplement_logs: 'id, userId, date, updatedAt',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    }).upgrade(async (tx) => {
      const { normalizeSupplementsValue, SUPPLEMENTS_META_PREFIX } = await import('./supplements');
      const meta = tx.table('meta');
      const rows = await meta.toArray();
      const suppRows = rows.filter((r: { key: string }) =>
        r.key.startsWith(SUPPLEMENTS_META_PREFIX),
      );
      const target = tx.table('supplement_logs');
      for (const row of suppRows) {
        const date = (row.key as string).slice(SUPPLEMENTS_META_PREFIX.length);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const payload = normalizeSupplementsValue(row.value);
        const zma = Boolean(payload.taken.zma);
        const d3k2 = Boolean(payload.taken.d3k2);
        const multi = Boolean(payload.taken.multi);
        const creatine = Boolean(payload.taken.creatine);
        await target.put({
          id: `${date}-supplements`,
          date,
          zma,
          d3k2,
          multi,
          creatine,
          allTaken: zma && d3k2 && multi && creatine,
          updatedAt: payload.updatedAt || new Date(0).toISOString(),
        });
      }
    });
    // v17 — user_goals table for dynamic History goals.
    this.version(17).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      supplement_logs: 'id, userId, date, updatedAt',
      user_goals: 'id, userId, liftId, active, updatedAt',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v18 — CBT thought records (synced, event-driven).
    this.version(18).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      cbt_thought_records: 'id, userId, date, createdAt, updatedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      supplement_logs: 'id, userId, date, updatedAt',
      user_goals: 'id, userId, liftId, active, updatedAt',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v19 — daily Stoic reflection (one row per calendar day).
    this.version(19).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      cbt_thought_records: 'id, userId, date, createdAt, updatedAt',
      stoic_checkins: 'id, userId, date, updatedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      supplement_logs: 'id, userId, date, updatedAt',
      user_goals: 'id, userId, liftId, active, updatedAt',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v20 — phase goals + 10-week block templates (local-only planning).
    this.version(20).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      cbt_thought_records: 'id, userId, date, createdAt, updatedAt',
      stoic_checkins: 'id, userId, date, updatedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      supplement_logs: 'id, userId, date, updatedAt',
      user_goals: 'id, userId, liftId, active, updatedAt',
      phase_goals: 'id, startDate, endDate, updatedAt',
      block_templates: 'id, anchorDate, updatedAt',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v21 — relationship check-ins (local-only, Dexie).
    this.version(21).stores({
      lifts: 'id, name',
      templates: 'id, dayOfWeek',
      prescriptions: 'id, templateId, liftId, [templateId+order]',
      session_logs: 'id, date, templateId',
      set_logs: 'id, sessionLogId, liftId, [sessionLogId+liftId+setIndex]',
      cardio_logs: 'id, date, sessionLogId',
      bodyweight_logs: 'id, date, isoWeek',
      body_measurement_logs: 'id, date',
      readiness_logs: 'id, sessionLogId, date',
      nutrition_logs: 'id, date',
      hydration_logs: 'id, date',
      sleep_logs: 'id, date',
      stress_logs: 'id, date, loggedAt',
      cbt_thought_records: 'id, userId, date, createdAt, updatedAt',
      stoic_checkins: 'id, userId, date, updatedAt',
      mindfulness_logs: 'id, date, loggedAt',
      injury_episodes: 'id, siteKey, startedAt',
      body_readiness_logs: 'id, date',
      supplement_logs: 'id, userId, date, updatedAt',
      user_goals: 'id, userId, liftId, active, updatedAt',
      phase_goals: 'id, startDate, endDate, updatedAt',
      block_templates: 'id, anchorDate, updatedAt',
      relationship_checkins: 'id, userId, date, updatedAt',
      dirty: 'id, table, rowId, enqueuedAt',
      meta: 'key',
    });
    // v22 — index user_goals.createdAt for export ordering.
    this.version(22).stores({
      user_goals: 'id, userId, liftId, active, createdAt, updatedAt',
    });
    // v23 — caffeine intake logs (synced).
    this.version(23).stores({
      caffeine_logs: 'id, userId, date, loggedAt, updatedAt',
    });
    // v24 — oral health daily checklist (synced).
    this.version(24).stores({
      oral_health_logs: 'id, userId, date, updatedAt',
    });
    // v25 — training checklist (synced).
    this.version(25).stores({
      training_checklist: 'id, userId, completed, createdAt, updatedAt',
    });
    // v26 — stoic moments: as-wanted quick capture (synced).
    this.version(26).stores({
      stoic_moments: 'id, userId, date, createdAt, updatedAt',
    });
    // v27 — named mesocycle blocks (explicit date ranges, synced).
    this.version(27).stores({
      named_mesocycles: 'id, userId, startDate, endDate, updatedAt',
    });
    // v28 — backfill muscleGroups on lifts seeded before catalog metadata was added.
    this.version(28).stores({}).upgrade(async (tx) => {
      const MUSCLE_GROUP_BACKFILL: Record<string, MuscleGroup[]> = {
        zercher_squat: ['quads', 'glutes', 'core', 'mid-back'],
        barbell_wrist_curl: ['forearms'],
        barbell_wrist_extension: ['forearms'],
        bonk_carry: ['core', 'traps', 'glutes', 'quads'],
      };
      const lifts = tx.table('lifts');
      const rows = (await lifts.toArray()) as Lift[];
      const modified: Lift[] = [];
      for (const row of rows) {
        const backfill = MUSCLE_GROUP_BACKFILL[row.id];
        if (!backfill) continue;
        const groups = row.muscleGroups;
        if (groups != null && groups.length > 0) continue;
        modified.push({ ...row, muscleGroups: backfill });
      }
      if (modified.length > 0) {
        await lifts.bulkPut(modified);
      }
    });
    // v29 — backfill btn_press (Behind-The-Neck Press) into live lifts catalog.
    this.version(29).stores({}).upgrade(async (tx) => {
      const exists = await (tx as unknown as WorkoutDB).lifts.get('btn_press');
      if (!exists) {
        await (tx as unknown as WorkoutDB).lifts.put({
          id: 'btn_press',
          name: 'Behind-The-Neck Press',
          equipment: 'barbell',
          loadUnit: 'lb',
          repUnit: 'reps',
          increment: 5,
          notes: 'Wide grip, bar descends behind neck. Requires good shoulder mobility.',
          pattern: 'vert-push',
          muscleGroups: ['front-delt', 'side-delt', 'triceps'],
        });
      }
    });
    // v30 — quick session saved loadouts per tier (synced).
    this.version(30).stores({
      quick_loadouts: 'id, userId, tier, updatedAt',
    });
    this.version(31).stores({}).upgrade(async (tx) => {
      const db = tx as unknown as WorkoutDB;
      const LIFT_CUES: Record<string, string> = {
        bp:               'Squeeze the bar — tight hands, try to bend the bar outward.',
        bp_paused:        'Squeeze the bar — tight hands, try to bend the bar outward.',
        wgbp:             'Squeeze the bar — tight hands, try to bend the bar outward.',
        cgbp:             'Squeeze the bar — tight hands, try to bend the bar outward.',
        back_squat:       'Squeeze the bar.',
        back_squat_paused:'Squeeze the bar.',
        front_squat:      'Squeeze the bar.',
        p1_bw:            'Bring the bar to you.',
        p1_eccentric:     'Bring the bar to you.',
        p1_assisted:      'Bring the bar to you.',
        dl:               'Leg press the weight away — push the ground down.',
        ddl:              'Leg press the weight away — push the ground down.',
      };
      const lifts = await db.lifts.toArray();
      const updated = lifts
        .filter((l) => LIFT_CUES[l.id] && !l.cue)
        .map((l) => ({ ...l, cue: LIFT_CUES[l.id] }));
      if (updated.length > 0) await db.lifts.bulkPut(updated);
    });
    // v32 — Overwhelm Protocol episode logs (synced).
    this.version(32).stores({
      overwhelm_episodes: 'id, userId, date, startedAt, updatedAt',
    });
    // v33 — pull-up tracker logs (synced).
    this.version(33).stores({
      pullup_logs: 'id, userId, date, loggedAt, updatedAt',
    });
    // v34 — backfill Olympic weightlifting lifts (competition + teaching progressions) into live catalog.
    this.version(34).stores({}).upgrade(async (tx) => {
      const db = tx as unknown as WorkoutDB;
      const OLY_LIFTS = [
        'sn','cj','cl','jk','power_snatch','muscle_snatch','hang_snatch','drop_snatch',
        'snatch_balance','oh_squat','power_clean','muscle_clean','hang_clean',
        'push_jerk','split_jerk','btn_jerk',
      ];
      const seedLifts = (await import('./seed')).LIFTS;
      const toAdd: Lift[] = [];
      for (const id of OLY_LIFTS) {
        const existing = await db.lifts.get(id);
        if (!existing) {
          const fromSeed = seedLifts.find((l) => l.id === id);
          if (fromSeed) toAdd.push(fromSeed);
        }
      }
      if (toAdd.length > 0) await db.lifts.bulkPut(toAdd);
    });
    // v35 — weightlifting complexes (saved ordered movement sequences).
    this.version(35).stores({
      complexes: 'id, userId, updatedAt',
    });
    // v36 — optional complexId on set_logs (not indexed).
    this.version(36).stores({}).upgrade(async () => {
      // complexId added to set_logs (not indexed). Old rows have it undefined. No data migration needed.
    });
    // v37 — backfill snatch pull and clean pull into live catalog.
    this.version(37).stores({}).upgrade(async (tx) => {
      const db = tx as unknown as WorkoutDB;
      const NEW_LIFTS = ['snatch_pull', 'clean_pull'];
      const seedLifts = (await import('./seed')).LIFTS;
      const toAdd: Lift[] = [];
      for (const id of NEW_LIFTS) {
        const existing = await db.lifts.get(id);
        if (!existing) {
          const fromSeed = seedLifts.find((l) => l.id === id);
          if (fromSeed) toAdd.push(fromSeed);
        }
      }
      if (toAdd.length > 0) await db.lifts.bulkPut(toAdd);
    });
    // v38 — optional bicep/thigh on body_measurement_logs (not indexed).
    this.version(38).stores({}).upgrade(async () => {
      // bicep/thigh added to body_measurement_logs (not indexed). Old rows have them undefined.
    });
    // v39 — task 006: optional mood/energy/focus/irritability/schoolLoad/sleepHours/tags on stress_logs, painSite on readiness_logs (not indexed).
    this.version(39).stores({}).upgrade(async () => {
      // New fields are optional and not indexed. Old rows have them undefined. No data migration needed.
    });
    // v40 — day notes moved out of `meta` so they sync.
    this.version(40).stores({
      day_notes: 'id, userId, date, updatedAt',
    }).upgrade(async (tx) => {
      const db = tx as unknown as WorkoutDB;
      const legacy = db.meta.where('key').startsWith(LEGACY_DAY_NOTES_META_PREFIX);
      const notes = legacyDayNotesFromMeta(await legacy.toArray());
      await db.day_notes.bulkPut(notes);
      await db.dirty.bulkPut(
        notes.map((note) => ({
          id: `day_notes:${note.id}`,
          table: 'day_notes' as const,
          rowId: note.id,
          op: 'upsert' as const,
          enqueuedAt: Date.now(),
        })),
      );
      await legacy.delete();
    });
    // v41 — task 013: planned Quick/Custom workouts.
    this.version(41).stores({
      workout_queue: 'id, userId, sortOrder, updatedAt',
    });
    // v42 — task 014: settings moved out of `meta` so they sync.
    this.version(42).stores({
      user_settings: 'id',
    }).upgrade(async (tx) => {
      const db = tx as unknown as WorkoutDB;
      const legacy = (await db.meta.toArray()).filter((row) => isSyncedSettingKey(row.key));
      const carried = carriedSettingsFromMeta(legacy, currentDeviceKind(), new Date().toISOString());
      await db.user_settings.bulkPut(carried);
      await db.dirty.bulkPut(
        carried.map((row) => ({
          id: `user_settings:${row.id}`,
          table: 'user_settings' as const,
          rowId: row.id,
          op: 'upsert' as const,
          enqueuedAt: Date.now(),
        })),
      );
      await db.meta.bulkDelete(legacy.map((row) => row.key));
    });
    // v43 — task 017: Bonk Check-in.
    this.version(43).stores({
      bonk_checkins: 'id, userId, date, loggedAt, updatedAt',
    });
    // v44 — task 018: tapped drinks.
    this.version(44).stores({
      bonk_drinks: 'id, userId, date, loggedAt, updatedAt',
    });
    // v45 — task 028: martial arts classes.
    this.version(45).stores({
      martial_arts_logs: 'id, userId, date, loggedAt, updatedAt',
    });
  }
}

export const SCHEMA_VERSION = 45;

let _db: WorkoutDB | null = null;
let _dbUserId: string | null = null;

function deleteStaleUnscopedWorkoutDb(): void {
  void Dexie.exists('workout').then((exists) => {
    if (exists) {
      console.log('[initDb] Deleting stale unscoped database');
      void Dexie.delete('workout');
    }
  });
}

async function openDbWithFallback(userId: string): Promise<WorkoutDB> {
  const name = `workout-${userId}`;
  try {
    const db = new WorkoutDB(name);
    await db.open();
    deleteStaleUnscopedWorkoutDb();
    return db;
  } catch (err) {
    console.error('DB open failed, attempting recovery:', err);
    await Dexie.delete(name);
    const db = new WorkoutDB(name);
    await db.open();
    deleteStaleUnscopedWorkoutDb();
    return db;
  }
}

export async function initDb(userId: string): Promise<WorkoutDB> {
  if (_db && _dbUserId === userId) {
    if (!_db.isOpen()) {
      try {
        await _db.open();
      } catch (err) {
        console.error('DB re-open failed, attempting recovery:', err);
        _db.close();
        _db = null;
        _dbUserId = null;
        _db = await openDbWithFallback(userId);
        _dbUserId = userId;
      }
    }
    return _db;
  }
  if (_db) {
    _db.close();
    _db = null;
    _dbUserId = null;
  }
  _db = await openDbWithFallback(userId);
  _dbUserId = userId;
  return _db;
}

export function getDb(): WorkoutDB {
  if (!_db) {
    throw new Error('DB not initialized. Call initDb(userId) first.');
  }
  return _db;
}

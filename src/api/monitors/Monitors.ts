// Monitors as the admin sees them: create, edit, pause, delete, and their history.
import { and, desc, eq, gte, sql } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { MonitorNotFound } from "#/contracts/monitors.ts";
import type {
  Check,
  Incident,
  Monitor,
  MonitorDetail,
  MonitorExport,
  MonitorInput,
  MonitorSummary,
} from "#/contracts/monitors.ts";

import { dayOf, uptime } from "../checks/rollup.ts";
import { Rollups } from "../checks/Rollups.ts";
import { batch, Db } from "../persistence/Database.ts";
import { checks, incidents, monitors } from "../persistence/schema.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Checks in a monitor's sparkline on the dashboard. */
const RECENT_CHECKS = 30;
const DETAIL_CHECKS = 100;
const DETAIL_INCIDENTS = 20;
const LISTED_INCIDENTS = 100;

type MonitorRow = typeof monitors.$inferSelect;
type CheckRow = typeof checks.$inferSelect;

const toMonitor = (row: MonitorRow): Monitor => ({
  id: row.id,
  name: row.name,
  url: row.url,
  method: row.method,
  intervalMinutes: row.intervalMinutes,
  timeoutMs: row.timeoutMs,
  headers: row.headers,
  body: row.body,
  assertions: row.assertions,
  retries: row.retries,
  degradedAboveMs: row.degradedAboveMs,
  paused: row.paused,
  status: row.status,
  lastCheckedAt: row.lastCheckedAt,
  lastLatencyMs: row.lastLatencyMs,
  lastError: row.lastError,
  createdAt: row.createdAt,
});

const toCheck = (row: Omit<CheckRow, "id">): Check => ({
  checkedAt: row.checkedAt,
  ok: row.ok,
  degraded: row.degraded,
  statusCode: row.statusCode,
  latencyMs: row.latencyMs,
  error: row.error,
});

export class Monitors extends Context.Service<
  Monitors,
  {
    readonly list: Effect.Effect<ReadonlyArray<MonitorSummary>>;
    readonly get: (id: string) => Effect.Effect<MonitorDetail, MonitorNotFound>;
    readonly create: (input: MonitorInput) => Effect.Effect<Monitor>;
    readonly update: (id: string, input: MonitorInput) => Effect.Effect<Monitor, MonitorNotFound>;
    readonly setPaused: (id: string, paused: boolean) => Effect.Effect<Monitor, MonitorNotFound>;
    readonly remove: (id: string) => Effect.Effect<void, MonitorNotFound>;
    readonly listIncidents: Effect.Effect<ReadonlyArray<Incident>>;
    /** Creates every monitor in the file in one batch; returns how many. */
    readonly importAll: (file: MonitorExport) => Effect.Effect<number>;
  }
>()("uptime-zero/monitors/Monitors") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const rollups = yield* Rollups;

  /** Share of successful checks per monitor over the last 24 hours, from raw checks. */
  const lastDayUptime = Effect.fn("Monitors.lastDayUptime")(function* (
    now: number,
    monitorId?: string,
  ) {
    const rows = yield* db
      .select({
        monitorId: checks.monitorId,
        total: sql<number>`count(*)`,
        up: sql<number>`sum(${checks.ok})`,
      })
      .from(checks)
      .where(
        and(
          gte(checks.checkedAt, now - DAY),
          monitorId === undefined ? undefined : eq(checks.monitorId, monitorId),
        ),
      )
      .groupBy(checks.monitorId);
    return new Map(rows.map((row) => [row.monitorId, row.up / row.total]));
  });

  const list = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const rows = yield* db.select().from(monitors).orderBy(monitors.name);
    const lastDay = yield* lastDayUptime(now);
    // The latest checks of every monitor in one query: rank each monitor's checks, keep the top.
    const ranked = db
      .select({
        monitorId: checks.monitorId,
        checkedAt: checks.checkedAt,
        ok: checks.ok,
        degraded: checks.degraded,
        statusCode: checks.statusCode,
        latencyMs: checks.latencyMs,
        error: checks.error,
        rank: sql<number>`row_number() over (partition by ${checks.monitorId} order by ${checks.checkedAt} desc)`.as(
          "rank",
        ),
      })
      .from(checks)
      .where(gte(checks.checkedAt, now - DAY))
      .as("ranked");
    const recent = yield* db
      .select()
      .from(ranked)
      .where(sql`${ranked.rank} <= ${RECENT_CHECKS}`)
      .orderBy(ranked.checkedAt);
    return rows.map((row) => ({
      monitor: toMonitor(row),
      uptime24h: lastDay.get(row.id) ?? null,
      recentChecks: recent.filter((check) => check.monitorId === row.id).map(toCheck),
    }));
  }).pipe(Effect.orDie, Effect.withSpan("Monitors.list"));

  const find = Effect.fn("Monitors.find")(function* (id: string) {
    const [row] = yield* db.select().from(monitors).where(eq(monitors.id, id)).pipe(Effect.orDie);
    if (row === undefined) {
      return yield* new MonitorNotFound({ id });
    }
    return row;
  });

  const get = Effect.fn("Monitors.get")(function* (id: string) {
    const row = yield* find(id);
    const now = yield* Clock.currentTimeMillis;
    // 7 and 30 days are UTC calendar days, today included: rolled-up totals plus today's checks.
    const [day, history, recentChecks, recentIncidents] = yield* Effect.all(
      [
        lastDayUptime(now, id),
        rollups.days([id], now - 29 * DAY),
        db
          .select()
          .from(checks)
          .where(eq(checks.monitorId, id))
          .orderBy(desc(checks.checkedAt))
          .limit(DETAIL_CHECKS),
        db
          .select()
          .from(incidents)
          .where(eq(incidents.monitorId, id))
          .orderBy(desc(incidents.startedAt))
          .limit(DETAIL_INCIDENTS),
      ],
      { concurrency: "unbounded" },
    ).pipe(Effect.orDie);
    return {
      monitor: toMonitor(row),
      uptime24h: day.get(id) ?? null,
      uptime7d: uptime(history, dayOf(now) - 6 * DAY),
      uptime30d: uptime(history),
      checks: recentChecks.map(toCheck),
      incidents: recentIncidents.map((incident) => ({ ...incident, monitorName: row.name })),
    };
  });

  const create = Effect.fn("Monitors.create")(function* (input: MonitorInput) {
    const now = yield* Clock.currentTimeMillis;
    const [row] = yield* db
      .insert(monitors)
      .values({ ...input, id: crypto.randomUUID(), createdAt: now, updatedAt: now })
      .returning()
      .pipe(Effect.orDie);
    if (row === undefined) {
      return yield* Effect.die("An insert returned no row");
    }
    return toMonitor(row);
  });

  /** Applies `changes`, or fails with `MonitorNotFound` when no row matched. */
  const patch = Effect.fn("Monitors.patch")(function* (
    id: string,
    changes: Partial<typeof monitors.$inferInsert>,
  ) {
    const now = yield* Clock.currentTimeMillis;
    const [row] = yield* db
      .update(monitors)
      .set({ ...changes, updatedAt: now })
      .where(eq(monitors.id, id))
      .returning()
      .pipe(Effect.orDie);
    if (row === undefined) {
      return yield* new MonitorNotFound({ id });
    }
    return toMonitor(row);
  });

  // A changed target is probed on the next run rather than after the old interval.
  const update = (id: string, input: MonitorInput) => patch(id, { ...input, nextCheckAt: 0 });

  const setPaused = (id: string, paused: boolean) =>
    patch(id, paused ? { paused } : { paused, nextCheckAt: 0 });

  const remove = Effect.fn("Monitors.remove")(function* (id: string) {
    const deleted = yield* db
      .delete(monitors)
      .where(eq(monitors.id, id))
      .returning({ id: monitors.id })
      .pipe(Effect.orDie);
    if (deleted.length === 0) {
      return yield* new MonitorNotFound({ id });
    }
  });

  const listIncidents = db
    .select({
      id: incidents.id,
      monitorId: incidents.monitorId,
      monitorName: monitors.name,
      startedAt: incidents.startedAt,
      resolvedAt: incidents.resolvedAt,
      cause: incidents.cause,
    })
    .from(incidents)
    .innerJoin(monitors, eq(monitors.id, incidents.monitorId))
    .orderBy(desc(incidents.startedAt))
    .limit(LISTED_INCIDENTS)
    .pipe(Effect.orDie, Effect.withSpan("Monitors.listIncidents"));

  const importAll = Effect.fn("Monitors.importAll")(function* (file: MonitorExport) {
    if (file.monitors.length === 0) {
      return 0;
    }
    const now = yield* Clock.currentTimeMillis;
    yield* batch(
      db,
      file.monitors.map((input) =>
        db
          .insert(monitors)
          .values({ ...input, id: crypto.randomUUID(), createdAt: now, updatedAt: now }),
      ),
    ).pipe(Effect.orDie);
    return file.monitors.length;
  });

  return Monitors.of({ list, get, create, update, setPaused, remove, listIncidents, importAll });
});

export const layer = Layer.effect(Monitors, make);

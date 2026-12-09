// Monitors as the admin sees them: create, edit, pause, delete, and their history.
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { SQLiteUpdateSetSource } from "drizzle-orm/sqlite-core";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { MonitorNotFound } from "#/contracts/monitors.ts";
import type {
  Check,
  Monitor,
  MonitorDetail,
  MonitorExport,
  MonitorInput,
  MonitorSummary,
  MonitorType,
  Outage,
} from "#/contracts/monitors.ts";

import { dayOf, uptime } from "../checks/rollup.ts";
import { Rollups } from "../checks/Rollups.ts";
import { expiryChecksFor } from "../expiry/rows.ts";
import { makePingToken, pingDueAt } from "../heartbeats/heartbeat.ts";
import { batch, Db } from "../persistence/Database.ts";
import { checks, monitors, outages } from "../persistence/schema.ts";
import { configColumns, probeConfig, toMonitor } from "./rows.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Checks in a monitor's sparkline on the dashboard. */
const RECENT_CHECKS = 30;
const DETAIL_CHECKS = 100;
const DETAIL_OUTAGES = 20;
const LISTED_OUTAGES = 100;

type CheckRow = typeof checks.$inferSelect;

/**
 * When a new, edited or resumed monitor is next due. An HTTP or TCP monitor is probed on the next run,
 * rather than after the old interval; a heartbeat gets a whole interval and its grace to ping.
 */
const firstDue = (
  monitor: {
    readonly type: MonitorType;
    readonly intervalMinutes: number;
    readonly graceMinutes: number;
  },
  now: number,
) => (monitor.type === "heartbeat" ? pingDueAt(now, monitor) : 0);

/**
 * `firstDue` for a monitor that exists. A run probing an HTTP or TCP monitor has claimed it by
 * moving its `nextCheckAt` an interval past the run (`Scheduler.ts`) and has not yet recorded the
 * run's time as `lastCheckedAt`; that claim stays, or the next run would probe the monitor alongside
 * it. The monitor is then next probed an interval after that run, with its new settings.
 */
const dueAfterEdit = (monitor: Parameters<typeof firstDue>[0], now: number): number | SQL =>
  monitor.type === "heartbeat"
    ? firstDue(monitor, now)
    : sql`case when ${monitors.type} <> 'heartbeat' and ${monitors.nextCheckAt} > coalesce(${monitors.lastCheckedAt}, 0) + ${monitors.intervalMinutes} * 60000 then ${monitors.nextCheckAt} else 0 end`;

/** The columns a monitor's settings write; `pingToken` as in `configColumns`. */
const inputColumns = (input: MonitorInput, pingToken: string | SQL, now: number) => {
  const columns = {
    ...configColumns(input.config, pingToken),
    name: input.name,
    intervalMinutes: input.intervalMinutes,
  };
  return { ...columns, nextCheckAt: firstDue(columns, now) };
};

/** A new monitor's row: a heartbeat gets its token here. */
const newRow = (input: MonitorInput, now: number) => ({
  ...inputColumns(input, makePingToken(), now),
  id: crypto.randomUUID(),
  createdAt: now,
  updatedAt: now,
});

const toCheck = (row: Omit<CheckRow, "id">): Check => ({
  checkedAt: row.checkedAt,
  ok: row.ok,
  degraded: row.degraded,
  maintenance: row.maintenance,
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
    /** A new ping token for a heartbeat; `MonitorNotFound` when no heartbeat has this id. */
    readonly rotatePingToken: (id: string) => Effect.Effect<Monitor, MonitorNotFound>;
    readonly listOutages: Effect.Effect<ReadonlyArray<Outage>>;
    /** Creates every monitor in the file in one batch; returns how many. */
    readonly importAll: (file: MonitorExport) => Effect.Effect<number>;
  }
>()("uptime-zero/monitors/Monitors") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const rollups = yield* Rollups;

  const list = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const rows = yield* db.select().from(monitors).orderBy(monitors.name);
    // Each monitor's latest checks through its (monitorId, checkedAt) index: one short index read
    // per monitor, however many checks it keeps.
    const latest = alias(checks, "latest");
    const [history, recent] = yield* Effect.all(
      [
        rollups.days(rows, now - 6 * DAY),
        db
          .select({
            monitorId: checks.monitorId,
            checkedAt: checks.checkedAt,
            ok: checks.ok,
            degraded: checks.degraded,
            maintenance: checks.maintenance,
            statusCode: checks.statusCode,
            latencyMs: checks.latencyMs,
            error: checks.error,
          })
          .from(monitors)
          .innerJoin(
            checks,
            inArray(
              checks.id,
              db
                .select({ id: latest.id })
                .from(latest)
                .where(eq(latest.monitorId, monitors.id))
                .orderBy(desc(latest.checkedAt))
                .limit(RECENT_CHECKS),
            ),
          )
          .orderBy(checks.checkedAt),
      ],
      { concurrency: "unbounded" },
    );
    return rows.map((row) => ({
      monitor: toMonitor(row),
      uptime7d: uptime(history.filter((day) => day.monitorId === row.id)),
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
    // Today, 7 and 30 days are UTC calendar days: rolled-up totals plus today's counts.
    const [history, recentChecks, recentOutages, expiry] = yield* Effect.all(
      [
        rollups.days([row], now - 29 * DAY),
        db
          .select()
          .from(checks)
          .where(eq(checks.monitorId, id))
          .orderBy(desc(checks.checkedAt))
          .limit(DETAIL_CHECKS),
        db
          .select()
          .from(outages)
          .where(eq(outages.monitorId, id))
          .orderBy(desc(outages.startedAt))
          .limit(DETAIL_OUTAGES),
        row.type === "heartbeat" ? Effect.succeed([]) : expiryChecksFor(db, probeConfig(row)),
      ],
      { concurrency: "unbounded" },
    ).pipe(Effect.orDie);
    return {
      monitor: toMonitor(row),
      uptimeToday: uptime(history, dayOf(now)),
      uptime7d: uptime(history, dayOf(now) - 6 * DAY),
      uptime30d: uptime(history),
      checks: recentChecks.map(toCheck),
      outages: recentOutages.map((outage) => ({ ...outage, monitorName: row.name })),
      expiry,
    };
  });

  const create = Effect.fn("Monitors.create")(function* (input: MonitorInput) {
    const now = yield* Clock.currentTimeMillis;
    const [row] = yield* db
      .insert(monitors)
      .values(newRow(input, now))
      .returning()
      .pipe(Effect.orDie);
    if (row === undefined) {
      return yield* Effect.die("An insert returned no row");
    }
    return toMonitor(row);
  });

  /**
   * Applies `changes` (given the time), or fails with `MonitorNotFound` when no row matched. Only
   * a heartbeat matches when `heartbeatOnly` is set.
   */
  const patch = Effect.fn("Monitors.patch")(function* (
    id: string,
    changes: (now: number) => SQLiteUpdateSetSource<typeof monitors>,
    heartbeatOnly = false,
  ) {
    const now = yield* Clock.currentTimeMillis;
    const [row] = yield* db
      .update(monitors)
      .set({ ...changes(now), updatedAt: now })
      .where(and(eq(monitors.id, id), heartbeatOnly ? eq(monitors.type, "heartbeat") : undefined))
      .returning()
      .pipe(Effect.orDie);
    if (row === undefined) {
      return yield* new MonitorNotFound({ id });
    }
    return toMonitor(row);
  });

  // An edited heartbeat keeps its ping URL.
  const update = (id: string, input: MonitorInput) =>
    patch(id, (now) => {
      const columns = inputColumns(
        input,
        sql`coalesce(${monitors.pingToken}, ${makePingToken()})`,
        now,
      );
      return { ...columns, nextCheckAt: dueAfterEdit(columns, now) };
    });

  const setPaused = Effect.fn("Monitors.setPaused")(function* (id: string, paused: boolean) {
    if (paused) {
      return yield* patch(id, () => ({ paused }));
    }
    const row = yield* find(id);
    return yield* patch(id, (now) => ({ paused, nextCheckAt: dueAfterEdit(row, now) }));
  });

  const rotatePingToken = (id: string) => patch(id, () => ({ pingToken: makePingToken() }), true);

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

  const listOutages = db
    .select({
      id: outages.id,
      monitorId: outages.monitorId,
      monitorName: monitors.name,
      startedAt: outages.startedAt,
      resolvedAt: outages.resolvedAt,
      cause: outages.cause,
    })
    .from(outages)
    .innerJoin(monitors, eq(monitors.id, outages.monitorId))
    .orderBy(desc(outages.startedAt))
    .limit(LISTED_OUTAGES)
    .pipe(Effect.orDie, Effect.withSpan("Monitors.listOutages"));

  const importAll = Effect.fn("Monitors.importAll")(function* (file: MonitorExport) {
    if (file.monitors.length === 0) {
      return 0;
    }
    const now = yield* Clock.currentTimeMillis;
    yield* batch(
      db,
      file.monitors.map((input) => db.insert(monitors).values(newRow(input, now))),
    ).pipe(Effect.orDie);
    return file.monitors.length;
  });

  return Monitors.of({
    list,
    get,
    create,
    update,
    setPaused,
    remove,
    rotatePingToken,
    listOutages,
    importAll,
  });
});

export const layer = Layer.effect(Monitors, make);

// Records a check, whoever made it: the scheduler's probes, a heartbeat's ping, or a ping that did
// not come. One D1 batch holds the check row, the monitor's new state (today's counts included),
// the outage change from `transition` and the alerts it queues, so they land together, or not at
// all when another write recorded a check on the monitor first. Several checks can share the batch.
import { and, eq, exists, isNull, sql } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import type { CheckOutcome, MonitorStatus } from "#/contracts/monitors.ts";

import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { checks, deliveries, monitorChannels, monitors, outages } from "../persistence/schema.ts";
import { dayOf } from "./rollup.ts";
import { transition } from "./transition.ts";

export interface CheckResult {
  readonly outcome: CheckOutcome;
  readonly statusCode: number | null;
  readonly latencyMs: number | null;
  readonly error: string | null;
}

/** The monitor as read before the check: the check's writes are guarded on this status. */
export interface CheckedMonitor {
  readonly id: string;
  readonly status: MonitorStatus;
}

/** What else the check sets on the monitor besides its status and counts. */
export interface MonitorChanges {
  readonly nextCheckAt: number;
  readonly lastPingAt?: number;
}

/** One check to record. */
export interface CheckRecord {
  readonly monitor: CheckedMonitor;
  readonly result: CheckResult;
  readonly changes: MonitorChanges;
  /**
   * The check was made during a maintenance window of its monitor, so a failure opens no outage and
   * sends no alert, and the check is counted apart from uptime.
   */
  readonly maintenance: boolean;
  /**
   * Record only while the monitor's `nextCheckAt` is still this: a missed ping must not count once
   * a ping has moved the deadline, which leaves the status as it was.
   */
  readonly ifDueAt?: number;
}

export class Recorder extends Context.Service<
  Recorder,
  {
    /** `false` when nothing was written, because the monitor changed after it was read. */
    readonly record: (check: CheckRecord, now: number) => Effect.Effect<boolean>;
    /** Records checks of different monitors in one batch, so one query; answers as `record` each. */
    readonly recordAll: (
      checks: ReadonlyArray<CheckRecord>,
      now: number,
    ) => Effect.Effect<ReadonlyArray<boolean>>;
  }
>()("uptime-zero/checks/Recorder") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  /**
   * One check's writes. Each is guarded on the status the check started from, so a run that overlaps
   * another one, a ping, or an edit cannot record a stale transition, nor open an outage or queue
   * alerts twice. The monitor update comes last: until it runs, the guard holds for them all, and
   * the row it returns says that it did.
   */
  const checkWrites = (
    { monitor, result, changes, maintenance, ifDueAt }: CheckRecord,
    now: number,
  ) => {
    const next = transition(monitor.status, result.outcome, maintenance);
    const day = dayOf(now);
    const up = result.outcome !== "down";
    const degraded = result.outcome === "degraded";
    // Today's uptime counts leave out checks made during maintenance; those have their own count.
    const counted = maintenance ? 0 : 1;
    const unchanged = and(
      eq(monitors.id, monitor.id),
      eq(monitors.status, monitor.status),
      ifDueAt === undefined ? undefined : eq(monitors.nextCheckAt, ifDueAt),
    );
    // The guarded monitor as a one-row source: an insert selecting from it inserts nothing once
    // another write has moved the monitor on.
    const guarded = db.select({ id: monitors.id }).from(monitors).where(unchanged);
    const writes: Array<BatchQuery> = [
      db.insert(checks).select((qb) =>
        qb
          .select({
            monitorId: monitors.id,
            checkedAt: sql<number>`${now}`.as("checkedAt"),
            ok: sql<boolean>`${up ? 1 : 0}`.as("ok"),
            degraded: sql<boolean>`${degraded ? 1 : 0}`.as("degraded"),
            maintenance: sql<boolean>`${maintenance ? 1 : 0}`.as("maintenance"),
            statusCode: sql<number | null>`${result.statusCode}`.as("statusCode"),
            latencyMs: sql<number | null>`${result.latencyMs}`.as("latencyMs"),
            error: sql<string | null>`${result.error}`.as("error"),
          })
          .from(monitors)
          .where(unchanged),
      ),
    ];
    if (next.outage === "open") {
      writes.push(
        db
          .insert(outages)
          .select((qb) =>
            qb
              .select({
                id: sql<string>`${crypto.randomUUID()}`.as("id"),
                monitorId: monitors.id,
                startedAt: sql<number>`${now}`.as("startedAt"),
                cause: sql<string>`${result.error ?? "Check failed"}`.as("cause"),
              })
              .from(monitors)
              .where(unchanged),
          )
          .onConflictDoNothing(),
      );
    }
    if (next.outage !== "none") {
      // One delivery per channel of the monitor, read in the insert itself.
      const down = next.outage === "open";
      writes.push(
        db.insert(deliveries).select((qb) =>
          qb
            .select({
              channelId: monitorChannels.channelId,
              monitorId: monitors.id,
              status: sql<"up" | "down">`${down ? "down" : "up"}`.as("status"),
              at: sql<number>`${now}`.as("at"),
              cause: sql<string | null>`${down ? (result.error ?? "Check failed") : null}`.as(
                "cause",
              ),
              nextAttemptAt: sql<number>`${now}`.as("nextAttemptAt"),
            })
            .from(monitorChannels)
            .innerJoin(monitors, eq(monitors.id, monitorChannels.monitorId))
            .where(unchanged),
        ),
      );
    }
    if (next.outage === "resolve") {
      writes.push(
        db
          .update(outages)
          .set({ resolvedAt: now })
          .where(
            and(eq(outages.monitorId, monitor.id), isNull(outages.resolvedAt), exists(guarded)),
          ),
      );
    }
    writes.push(
      db
        .update(monitors)
        .set({
          ...changes,
          status: next.status,
          lastCheckedAt: now,
          lastLatencyMs: result.latencyMs,
          lastError: result.error,
          // Counted in SQL, not from the row read before the check: a run still retrying this
          // monitor may record its check meanwhile. A check on a new day starts them over.
          countedDay: day,
          dayTotal: sql`case when ${monitors.countedDay} = ${day} then ${monitors.dayTotal} else 0 end + ${counted}`,
          dayUp: sql`case when ${monitors.countedDay} = ${day} then ${monitors.dayUp} else 0 end + ${up ? counted : 0}`,
          dayDegraded: sql`case when ${monitors.countedDay} = ${day} then ${monitors.dayDegraded} else 0 end + ${degraded ? counted : 0}`,
          dayMaintenance: sql`case when ${monitors.countedDay} = ${day} then ${monitors.dayMaintenance} else 0 end + ${1 - counted}`,
        })
        .where(unchanged)
        .returning({ id: monitors.id }),
    );
    return { writes, next };
  };

  const recordAll = Effect.fn("Recorder.recordAll")(function* (
    records: ReadonlyArray<CheckRecord>,
    now: number,
  ) {
    const planned = records.map((check) => ({ check, ...checkWrites(check, now) }));
    const rows = yield* batch(
      db,
      planned.flatMap(({ writes }) => writes),
    );
    const landed: Array<boolean> = [];
    let last = -1;
    for (const { check, writes, next } of planned) {
      last += writes.length;
      const recorded = (rows[last]?.length ?? 0) > 0;
      landed.push(recorded);
      if (recorded && next.outage !== "none") {
        yield* Effect.logInfo("Monitor changed status", {
          monitorId: check.monitor.id,
          status: next.status,
        });
      }
    }
    return landed;
  }, Effect.orDie);

  const record = (check: CheckRecord, now: number) =>
    recordAll([check], now).pipe(Effect.map(([recorded]) => recorded === true));

  return Recorder.of({ record, recordAll });
});

export const layer = Layer.effect(Recorder, make);

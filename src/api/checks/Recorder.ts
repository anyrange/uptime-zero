// Records a check, whoever made it: the scheduler's probes, a heartbeat's ping, or a ping that did
// not come. One D1 batch holds the check row, the monitor's new state (today's counts included),
// the outage change from `transition` and the alerts it queues, so they land together.
import { and, eq, isNull, sql } from "drizzle-orm";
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

/** The monitor as read before the check: the update is guarded on this status. */
export interface CheckedMonitor {
  readonly id: string;
  readonly status: MonitorStatus;
}

/** What else the check sets on the monitor besides its status and counts. */
export interface MonitorChanges {
  readonly nextCheckAt: number;
  readonly lastPingAt?: number;
}

export class Recorder extends Context.Service<
  Recorder,
  {
    /**
     * `maintenance`: the check was made during a maintenance window of its monitor, so a failure
     * opens no outage and sends no alert, and the check is counted apart from uptime.
     */
    readonly record: (
      monitor: CheckedMonitor,
      result: CheckResult,
      now: number,
      changes: MonitorChanges,
      maintenance: boolean,
    ) => Effect.Effect<void>;
  }
>()("uptime-zero/checks/Recorder") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  /**
   * The monitor update is guarded on the status the check started from, so a run that overlaps
   * another one, a ping, or an edit cannot record a stale transition.
   */
  const record = Effect.fn("Recorder.record")(function* (
    monitor: CheckedMonitor,
    result: CheckResult,
    now: number,
    changes: MonitorChanges,
    maintenance: boolean,
  ) {
    const next = transition(monitor.status, result.outcome, maintenance);
    const day = dayOf(now);
    const up = result.outcome !== "down";
    const degraded = result.outcome === "degraded";
    // Today's uptime counts leave out checks made during maintenance; those have their own count.
    const counted = maintenance ? 0 : 1;
    const writes: Array<BatchQuery> = [
      db.insert(checks).values({
        monitorId: monitor.id,
        checkedAt: now,
        ok: up,
        degraded,
        maintenance,
        statusCode: result.statusCode,
        latencyMs: result.latencyMs,
        error: result.error,
      }),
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
        .where(and(eq(monitors.id, monitor.id), eq(monitors.status, monitor.status))),
    ];
    if (next.outage === "open") {
      writes.push(
        db
          .insert(outages)
          .values({
            id: crypto.randomUUID(),
            monitorId: monitor.id,
            startedAt: now,
            cause: result.error ?? "Check failed",
          })
          .onConflictDoNothing(),
      );
    }
    if (next.outage !== "none") {
      // Only a status change reads the monitor's channels, so a steady run costs no extra query.
      const subscribed = yield* db
        .select({ channelId: monitorChannels.channelId })
        .from(monitorChannels)
        .where(eq(monitorChannels.monitorId, monitor.id));
      if (subscribed.length > 0) {
        const down = next.outage === "open";
        writes.push(
          db.insert(deliveries).values(
            subscribed.map(({ channelId }) => ({
              channelId,
              monitorId: monitor.id,
              status: down ? ("down" as const) : ("up" as const),
              at: now,
              cause: down ? (result.error ?? "Check failed") : null,
              nextAttemptAt: now,
            })),
          ),
        );
      }
    }
    if (next.outage === "resolve") {
      writes.push(
        db
          .update(outages)
          .set({ resolvedAt: now })
          .where(and(eq(outages.monitorId, monitor.id), isNull(outages.resolvedAt))),
      );
    }
    yield* batch(db, writes);
    if (next.outage !== "none") {
      yield* Effect.logInfo("Monitor changed status", {
        monitorId: monitor.id,
        status: next.status,
      });
    }
  }, Effect.orDie);

  return Recorder.of({ record });
});

export const layer = Layer.effect(Recorder, make);

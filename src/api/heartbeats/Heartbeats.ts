// Heartbeat monitors: a ping records a check, and the minute cron records a missed one when a
// heartbeat is late. Neither sends a request, so heartbeats take nothing from the probe budget.
// Both go through the `Recorder`, so outages, alerts and maintenance work as for HTTP checks.
import { and, asc, eq, lte } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { Recorder } from "../checks/Recorder.ts";
import { Maintenance } from "../maintenance/Maintenance.ts";
import { Db } from "../persistence/Database.ts";
import { monitors } from "../persistence/schema.ts";
import { FAILED_PING_ERROR, isLate, missedError, nextMissAt, pingDueAt } from "./heartbeat.ts";

/**
 * Late heartbeats one cron run records, all in one D1 batch: D1's free plan allows a run 50 queries,
 * and the probes and alerts beside this take most of them (`minute.ts`). The rest wait a minute,
 * which keeps a run inside its CPU time.
 */
export const MAX_LATE_PER_RUN = 50;

/** Reads of the monitor per ping: another check may change it between the read and the record. */
const PING_ATTEMPTS = 3;

export class Heartbeats extends Context.Service<
  Heartbeats,
  {
    /**
     * Records a ping: up, or down for `/fail`. `false` when no heartbeat has this token. A paused
     * heartbeat accepts the ping and records nothing.
     */
    readonly ping: (token: string, outcome: "up" | "down", now: number) => Effect.Effect<boolean>;
    /**
     * Marks down, with a missed check, every heartbeat whose deadline passed before `now`; those in
     * `inMaintenance` as missed during maintenance.
     */
    readonly markLate: (
      now: number,
      inMaintenance: ReadonlySet<string>,
    ) => Effect.Effect<{ readonly missed: number }>;
  }
>()("uptime-zero/heartbeats/Heartbeats") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const recorder = yield* Recorder;
  const maintenance = yield* Maintenance;

  const ping = Effect.fn("Heartbeats.ping")(function* (
    token: string,
    outcome: "up" | "down",
    now: number,
  ) {
    for (let attempt = 0; attempt < PING_ATTEMPTS; attempt++) {
      const [monitor] = yield* db
        .select()
        .from(monitors)
        .where(and(eq(monitors.pingToken, token), eq(monitors.type, "heartbeat")));
      if (monitor === undefined) {
        return false;
      }
      if (monitor.paused) {
        return true;
      }
      const inMaintenance = yield* maintenance.monitorsIn(now);
      const recorded = yield* recorder.record(
        {
          monitor,
          result: {
            outcome,
            statusCode: null,
            latencyMs: null,
            error: outcome === "down" ? FAILED_PING_ERROR : null,
          },
          changes: { nextCheckAt: pingDueAt(now, monitor), lastPingAt: now },
          maintenance: inMaintenance.has(monitor.id),
        },
        now,
      );
      if (recorded) {
        return true;
      }
    }
    // A server error, so the job's `curl --retry` pings again; "OK" would lose the ping.
    return yield* Effect.die(new Error("The heartbeat kept changing while its ping was recorded"));
  }, Effect.orDie);

  const markLate = Effect.fn("Heartbeats.markLate")(function* (
    now: number,
    inMaintenance: ReadonlySet<string>,
  ) {
    const due = yield* db
      .select()
      .from(monitors)
      .where(
        and(
          eq(monitors.type, "heartbeat"),
          eq(monitors.paused, false),
          lte(monitors.nextCheckAt, now),
        ),
      )
      .orderBy(asc(monitors.nextCheckAt))
      .limit(MAX_LATE_PER_RUN);
    const late = due.filter((monitor) => isLate(now, monitor.nextCheckAt));
    if (late.length === 0) {
      return { missed: 0 };
    }
    const recorded = yield* recorder
      .recordAll(
        late.map((monitor) => ({
          monitor,
          result: {
            outcome: "down",
            statusCode: null,
            latencyMs: null,
            error: missedError(monitor),
          },
          changes: { nextCheckAt: nextMissAt(now, monitor.intervalMinutes) },
          maintenance: inMaintenance.has(monitor.id),
          // A ping that came since they were read is not a miss.
          ifDueAt: monitor.nextCheckAt,
        })),
        now,
      )
      .pipe(
        // A failed write must not stop the run's alerts; they are still late next minute.
        Effect.catchCause((cause) =>
          Effect.logError("Failed to record missed pings", { cause }).pipe(Effect.as([])),
        ),
      );
    return { missed: recorded.filter(Boolean).length };
  }, Effect.orDie);

  return Heartbeats.of({ ping, markLate });
});

export const layer = Layer.effect(Heartbeats, make);

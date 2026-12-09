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
 * Late heartbeats one cron run records. Each is one D1 batch and no subrequest; the rest wait a
 * minute, which keeps a run inside its CPU time.
 */
export const MAX_LATE_PER_RUN = 50;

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
    const [monitor] = yield* db
      .select()
      .from(monitors)
      .where(and(eq(monitors.pingToken, token), eq(monitors.type, "heartbeat")));
    if (monitor === undefined) {
      return false;
    }
    if (!monitor.paused) {
      const inMaintenance = yield* maintenance.monitorsIn(now);
      yield* recorder.record(
        monitor,
        {
          outcome,
          statusCode: null,
          latencyMs: null,
          error: outcome === "down" ? FAILED_PING_ERROR : null,
        },
        now,
        { nextCheckAt: pingDueAt(now, monitor), lastPingAt: now },
        inMaintenance.has(monitor.id),
      );
    }
    return true;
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
    yield* Effect.forEach(
      late,
      (monitor) =>
        recorder
          .record(
            monitor,
            { outcome: "down", statusCode: null, latencyMs: null, error: missedError(monitor) },
            now,
            { nextCheckAt: nextMissAt(now, monitor.intervalMinutes) },
            inMaintenance.has(monitor.id),
          )
          .pipe(
            // One monitor's failed write must not stop the others.
            Effect.catchCause((cause) =>
              Effect.logError("Failed to record a missed ping", { monitorId: monitor.id, cause }),
            ),
          ),
      { discard: true },
    );
    return { missed: late.length };
  }, Effect.orDie);

  return Heartbeats.of({ ping, markLate });
});

export const layer = Layer.effect(Heartbeats, make);

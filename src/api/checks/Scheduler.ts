// Runs the checks that are due. A cron fires it once a minute (Api.ts): Cloudflare's free plan
// gives every invocation 50 subrequests, shared with the alerts sent after the checks
// (`MAX_DELIVERIES_PER_RUN`), so one run sends at most `MAX_PROBES_PER_RUN` probe requests,
// retries included, and leaves the rest for the next minute, oldest due first.
import { and, asc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { checks, deliveries, incidents, monitorChannels, monitors } from "../persistence/schema.ts";
import * as Probe from "./Probe.ts";
import { takeWithinBudget } from "./budget.ts";
import { dayOf } from "./rollup.ts";
import { transition } from "./transition.ts";

/**
 * Probe requests per run. A monitor reserves one per attempt it may need (`takeWithinBudget`).
 * With `MAX_DELIVERIES_PER_RUN` it leaves 10 of the 50 subrequests for redirects: a probe follows
 * them, and each one is a subrequest of its own.
 */
export const MAX_PROBES_PER_RUN = 32;
const CONCURRENCY = 10;

export class Scheduler extends Context.Service<
  Scheduler,
  {
    /** Probes every monitor due at `now` (the cron's scheduled time) and records the results. */
    readonly runDue: (now: number) => Effect.Effect<{ readonly checked: number }>;
  }
>()("uptime-zero/checks/Scheduler") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const probe = yield* Probe.Probe;

  type DueMonitor = typeof monitors.$inferSelect;

  /**
   * One D1 batch per check: the check row, the incident change, the alerts it queues and the
   * monitor's new state, today's counts included, land together. The monitor update is guarded on the status the check started from, so a run that
   * overlaps another one, or an edit, cannot record a stale transition.
   */
  const record = Effect.fn("Scheduler.record")(function* (
    monitor: DueMonitor,
    result: Probe.ProbeResult,
    now: number,
  ) {
    const next = transition(monitor.status, result.outcome);
    const day = dayOf(now);
    const up = result.outcome !== "down";
    const degraded = result.outcome === "degraded";
    const writes: Array<BatchQuery> = [
      db.insert(checks).values({
        monitorId: monitor.id,
        checkedAt: now,
        ok: up,
        degraded,
        statusCode: result.statusCode,
        latencyMs: result.latencyMs,
        error: result.error,
      }),
      db
        .update(monitors)
        .set({
          status: next.status,
          lastCheckedAt: now,
          lastLatencyMs: result.latencyMs,
          lastError: result.error,
          nextCheckAt: now + monitor.intervalMinutes * 60_000,
          // Counted in SQL, not from the row read before probing: a run still retrying this
          // monitor may record its check meanwhile. A check on a new day starts them over.
          countedDay: day,
          dayTotal: sql`case when ${monitors.countedDay} = ${day} then ${monitors.dayTotal} else 0 end + 1`,
          dayUp: sql`case when ${monitors.countedDay} = ${day} then ${monitors.dayUp} else 0 end + ${up ? 1 : 0}`,
          dayDegraded: sql`case when ${monitors.countedDay} = ${day} then ${monitors.dayDegraded} else 0 end + ${degraded ? 1 : 0}`,
        })
        .where(and(eq(monitors.id, monitor.id), eq(monitors.status, monitor.status))),
    ];
    if (next.incident === "open") {
      writes.push(
        db
          .insert(incidents)
          .values({
            id: crypto.randomUUID(),
            monitorId: monitor.id,
            startedAt: now,
            cause: result.error ?? "Check failed",
          })
          .onConflictDoNothing(),
      );
    }
    if (next.incident !== "none") {
      // Only a status change reads the monitor's channels, so a steady run costs no extra query.
      const subscribed = yield* db
        .select({ channelId: monitorChannels.channelId })
        .from(monitorChannels)
        .where(eq(monitorChannels.monitorId, monitor.id));
      if (subscribed.length > 0) {
        const down = next.incident === "open";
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
    if (next.incident === "resolve") {
      writes.push(
        db
          .update(incidents)
          .set({ resolvedAt: now })
          .where(and(eq(incidents.monitorId, monitor.id), isNull(incidents.resolvedAt))),
      );
    }
    yield* batch(db, writes);
    if (next.incident !== "none") {
      yield* Effect.logInfo("Monitor changed status", {
        monitorId: monitor.id,
        status: next.status,
      });
    }
  });

  const runDue = Effect.fn("Scheduler.runDue")(function* (now: number) {
    const candidates = yield* db
      .select()
      .from(monitors)
      .where(and(eq(monitors.paused, false), lte(monitors.nextCheckAt, now)))
      .orderBy(asc(monitors.nextCheckAt))
      .limit(MAX_PROBES_PER_RUN);
    const picked = takeWithinBudget(candidates, MAX_PROBES_PER_RUN);
    if (picked.length === 0) {
      return { checked: 0 };
    }
    // Claim them before probing: with retries a run can outlast the minute, and the next run must
    // not probe them again. Only the rows still due are claimed, so two runs never share one.
    const claimed = yield* db
      .update(monitors)
      .set({ nextCheckAt: sql`${now} + ${monitors.intervalMinutes} * 60000` })
      .where(
        and(
          inArray(
            monitors.id,
            picked.map((monitor) => monitor.id),
          ),
          lte(monitors.nextCheckAt, now),
        ),
      )
      .returning({ id: monitors.id });
    const claimedIds = new Set(claimed.map((row) => row.id));
    const due = picked.filter((monitor) => claimedIds.has(monitor.id));

    yield* Effect.forEach(
      due,
      (monitor) =>
        probe.run(monitor).pipe(
          Effect.flatMap((result) => record(monitor, result, now)),
          // One monitor's failed write must not stop the others.
          Effect.catchCause((cause) =>
            Effect.logError("Failed to record a check", { monitorId: monitor.id, cause }),
          ),
        ),
      { concurrency: CONCURRENCY, discard: true },
    );
    return { checked: due.length };
  }, Effect.orDie);

  return Scheduler.of({ runDue });
});

export const layer = Layer.effect(Scheduler, make);

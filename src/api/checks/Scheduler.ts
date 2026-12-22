// Runs the HTTP and TCP checks that are due; heartbeats send no request (`heartbeats/Heartbeats.ts`). A
// cron fires it once a minute (App.ts): Cloudflare's free plan gives every invocation 50
// subrequests, shared with the alerts sent after the checks (`MAX_DELIVERIES_PER_RUN`), so one run
// sends at most `MAX_PROBES_PER_RUN` probe requests (a TCP connection is one), retries included, and leaves the rest for the
// next minute, oldest due first.
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { probeConfig } from "../monitors/rows.ts";
import { Db } from "../persistence/Database.ts";
import { monitors } from "../persistence/schema.ts";
import * as Probe from "./Probe.ts";
import { Recorder } from "./Recorder.ts";
import { takeWithinBudget } from "./budget.ts";

/**
 * Probe requests per run. A monitor reserves one per attempt it may need (`takeWithinBudget`).
 * With `MAX_DELIVERIES_PER_RUN` it leaves 10 of the 50 subrequests for redirects: a probe follows
 * them, and each one is a subrequest of its own.
 */
export const MAX_PROBES_PER_RUN = 32;
/**
 * A Worker has at most six connections waiting for an answer; a seventh queues, and the wait would
 * count as the monitor's latency and against its timeout.
 */
const CONCURRENCY = 6;

export class Scheduler extends Context.Service<
  Scheduler,
  {
    /**
     * Probes every HTTP and TCP monitor due at `now` (the cron's scheduled time) and records the results;
     * those in `inMaintenance` as made during maintenance.
     */
    readonly runDue: (
      now: number,
      inMaintenance: ReadonlySet<string>,
    ) => Effect.Effect<{ readonly checked: number }>;
  }
>()("uptime-zero/checks/Scheduler") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const probe = yield* Probe.Probe;
  const recorder = yield* Recorder;

  const runDue = Effect.fn("Scheduler.runDue")(function* (
    now: number,
    inMaintenance: ReadonlySet<string>,
  ) {
    const candidates = yield* db
      .select()
      .from(monitors)
      .where(
        and(
          inArray(monitors.type, ["http", "tcp"]),
          eq(monitors.paused, false),
          lte(monitors.nextCheckAt, now),
        ),
      )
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
        probe.run(probeConfig(monitor)).pipe(
          Effect.flatMap((result) =>
            recorder.record(
              {
                monitor,
                result,
                changes: { nextCheckAt: now + monitor.intervalMinutes * 60_000 },
                maintenance: inMaintenance.has(monitor.id),
              },
              now,
            ),
          ),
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

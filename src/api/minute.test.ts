import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as Probe from "./checks/Probe.ts";
import * as Recorder from "./checks/Recorder.ts";
import * as Scheduler from "./checks/Scheduler.ts";
import { MAX_PROBES_PER_RUN } from "./checks/Scheduler.ts";
import * as Heartbeats from "./heartbeats/Heartbeats.ts";
import { MAX_LATE_PER_RUN } from "./heartbeats/Heartbeats.ts";
import * as Maintenance from "./maintenance/Maintenance.ts";
import { runMinute } from "./minute.ts";
import * as Notifications from "./notifications/Notifications.ts";
import { MAX_DELIVERIES_PER_RUN } from "./notifications/Notifications.ts";
import { Db } from "./persistence/Database.ts";
import { channels, deliveries, monitorChannels, monitors } from "./persistence/schema.ts";
import { makeTestDb, monitorRow } from "./persistence/testing.ts";

const NOW = 1_000_000;
/** D1's free plan, per invocation. */
const D1_QUERIES = 50;

/** A database with `rows` alerting one webhook, and the minute run with `probe` as its network. */
const setup = (
  rows: ReadonlyArray<typeof monitors.$inferInsert>,
  probe: Effect.Effect<Recorder.CheckResult>,
  webhookStatus = 204,
) =>
  Effect.gen(function* () {
    const { db, usage } = yield* makeTestDb;
    yield* db.insert(channels).values({
      id: "hook",
      name: "Hook",
      config: { provider: "webhook", url: "https://hooks.example.com/", headers: [] },
      createdAt: 0,
      updatedAt: 0,
    });
    for (const row of rows) {
      yield* db.insert(monitors).values(row);
      yield* db.insert(monitorChannels).values({ monitorId: row.id, channelId: "hook" });
    }
    const sent: Array<string> = [];
    const idempotencyKeys: Array<string | undefined> = [];
    const client = HttpClient.make((request) =>
      Effect.sync(() => {
        if (request.body._tag === "Uint8Array") {
          sent.push(new TextDecoder().decode(request.body.body));
          idempotencyKeys.push(request.headers["idempotency-key"]);
        }
        return HttpClientResponse.fromWeb(request, new Response(null, { status: webhookStatus }));
      }),
    );
    const runAt = (now: number) =>
      runMinute(now).pipe(
        Effect.provide(
          Layer.mergeAll(
            Scheduler.layer.pipe(
              Layer.provide(Layer.succeed(Probe.Probe, Probe.Probe.of({ run: () => probe }))),
            ),
            Heartbeats.layer,
            Maintenance.layer,
            Notifications.layer,
          ).pipe(
            Layer.provide(Recorder.layer),
            Layer.provide(Maintenance.layer),
            Layer.provide(Layer.succeed(HttpClient.HttpClient, client)),
            Layer.provide(Layer.succeed(Db, db)),
          ),
        ),
      );
    return { db, usage, sent, idempotencyKeys, run: runAt(NOW), runAt };
  });

const down = { outcome: "down", statusCode: 503, latencyMs: 5, error: "HTTP 503" } as const;
const many = <A>(count: number, make: (index: number) => A) =>
  Array.from({ length: count }, (_, index) => make(index));

describe("runMinute", () => {
  it.effect("sends its alerts within D1's query limit when everything goes down at once", () =>
    Effect.gen(function* () {
      const { db, usage, sent, run } = yield* setup(
        [
          ...many(MAX_PROBES_PER_RUN, (index) => monitorRow(`http-${index}`)),
          ...many(MAX_LATE_PER_RUN, (index) =>
            monitorRow(`job-${index}`, { type: "heartbeat", pingToken: `token-${index}` }),
          ),
        ],
        Effect.succeed(down),
      );
      usage.queries = 0;
      usage.maxQueries = D1_QUERIES;
      yield* run;
      usage.maxQueries = Infinity;

      expect(sent).toHaveLength(MAX_DELIVERIES_PER_RUN);
      const rows = yield* db.select().from(monitors);
      expect(rows.filter((row) => row.status !== "down")).toEqual([]);
      expect(yield* db.select().from(deliveries)).toHaveLength(
        MAX_PROBES_PER_RUN + MAX_LATE_PER_RUN - MAX_DELIVERIES_PER_RUN,
      );
    }),
  );

  it.effect("probes no more monitors at once than a Worker has connections", () =>
    Effect.gen(function* () {
      let open = 0;
      let most = 0;
      const { run } = yield* setup(
        many(12, (index) => monitorRow(`http-${index}`)),
        Effect.gen(function* () {
          open += 1;
          most = Math.max(most, open);
          yield* Effect.yieldNow;
          open -= 1;
          return down;
        }),
      );
      yield* run;
      expect(most).toBe(6);
    }),
  );

  it.effect("leaves a monitored URL's secrets out of its alert", () =>
    Effect.gen(function* () {
      const { sent, run } = yield* setup(
        [monitorRow("api", { url: "https://user:pass@api.example.com/health?key=secret" })],
        Effect.succeed(down),
      );
      yield* run;
      expect(sent).toHaveLength(1);
      expect(sent[0]).toContain('"url":"https://api.example.com/health"');
      expect(sent[0]).not.toMatch(/secret|pass/);
    }),
  );

  it.effect("retries an alert with the same idempotency key", () =>
    Effect.gen(function* () {
      const { idempotencyKeys, run, runAt } = yield* setup(
        [monitorRow("api"), monitorRow("web")],
        Effect.succeed(down),
        503,
      );
      yield* run;
      yield* runAt(NOW + 60_000);
      expect(idempotencyKeys).toHaveLength(4);
      expect(new Set(idempotencyKeys)).toEqual(new Set(["hook/1", "hook/2"]));
    }),
  );
});

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as Recorder from "../checks/Recorder.ts";
import * as Maintenance from "../maintenance/Maintenance.ts";
import { Db } from "../persistence/Database.ts";
import { checks, monitors, outages } from "../persistence/schema.ts";
import { makeTestDb, monitorRow } from "../persistence/testing.ts";
import * as Heartbeats from "./Heartbeats.ts";

const MINUTE = 60_000;
const TOKEN = "t".repeat(22);
/** Past the deadline of `job`. */
const NOW = 10 * MINUTE;

/** A late heartbeat, and the service over the real `Recorder` or one given. */
const setup = Effect.gen(function* () {
  const { db } = yield* makeTestDb;
  yield* db.insert(monitors).values(
    monitorRow("job", {
      type: "heartbeat",
      pingToken: TOKEN,
      graceMinutes: 1,
      nextCheckAt: NOW - 1,
    }),
  );
  const layerDb = Layer.succeed(Db, db);
  const recorder = yield* Effect.service(Recorder.Recorder).pipe(
    Effect.provide(Recorder.layer.pipe(Layer.provide(layerDb))),
  );
  const heartbeatsWith = (value: Recorder.Recorder["Service"]) =>
    Effect.service(Heartbeats.Heartbeats).pipe(
      Effect.provide(
        Heartbeats.layer.pipe(
          Layer.provide(Layer.succeed(Recorder.Recorder, value)),
          Layer.provide(Maintenance.layer),
          Layer.provide(layerDb),
        ),
      ),
    );
  const state = Effect.gen(function* () {
    const [monitor] = yield* db.select().from(monitors);
    return {
      status: monitor?.status,
      lastPingAt: monitor?.lastPingAt,
      nextCheckAt: monitor?.nextCheckAt,
      checks: (yield* db.select().from(checks)).map((check) => check.ok),
      outages: (yield* db.select().from(outages)).map((outage) => outage.resolvedAt),
    };
  });
  return { recorder, heartbeats: yield* heartbeatsWith(recorder), heartbeatsWith, state };
});

describe("Heartbeats", () => {
  it.effect("marks a silent heartbeat down, and the next ping brings it back", () =>
    Effect.gen(function* () {
      const { heartbeats, state } = yield* setup;
      expect(yield* heartbeats.markLate(NOW, new Set())).toEqual({ missed: 1 });
      expect(yield* state).toMatchObject({ status: "down", checks: [false], outages: [null] });
      expect(yield* heartbeats.ping(TOKEN, "up", NOW + 1)).toBe(true);
      expect(yield* state).toMatchObject({ status: "up", checks: [false, true] });
      expect((yield* state).outages).toEqual([NOW + 1]);
    }),
  );

  it.effect("does not mark down a heartbeat whose ping lands after it was read as late", () =>
    Effect.gen(function* () {
      const { recorder, heartbeats, heartbeatsWith, state } = yield* setup;
      const overtaken = yield* heartbeatsWith({
        ...recorder,
        recordAll: (records, now) =>
          heartbeats
            .ping(TOKEN, "up", NOW + 1)
            .pipe(Effect.andThen(recorder.recordAll(records, now))),
      });
      expect(yield* overtaken.markLate(NOW, new Set())).toEqual({ missed: 0 });
      expect(yield* state).toEqual({
        status: "up",
        lastPingAt: NOW + 1,
        nextCheckAt: NOW + 1 + 6 * MINUTE,
        checks: [true],
        outages: [],
      });
    }),
  );

  it.effect("keeps a ping that finds its heartbeat marked down after it was read", () =>
    Effect.gen(function* () {
      const { recorder, heartbeats, heartbeatsWith, state } = yield* setup;
      let overtaken = false;
      const pinged = yield* heartbeatsWith({
        ...recorder,
        record: (check, now) =>
          Effect.suspend(() => {
            if (overtaken) {
              return recorder.record(check, now);
            }
            overtaken = true;
            return heartbeats
              .markLate(NOW, new Set())
              .pipe(Effect.andThen(recorder.record(check, now)));
          }),
      });
      expect(yield* pinged.ping(TOKEN, "up", NOW + 1)).toBe(true);
      expect(yield* state).toMatchObject({
        status: "up",
        lastPingAt: NOW + 1,
        checks: [false, true],
        outages: [NOW + 1],
      });
    }),
  );

  it.effect("fails, rather than answering OK, when a ping could not be recorded", () =>
    Effect.gen(function* () {
      const { recorder, heartbeatsWith } = yield* setup;
      const stuck = yield* heartbeatsWith({ ...recorder, record: () => Effect.succeed(false) });
      expect((yield* Effect.exit(stuck.ping(TOKEN, "up", NOW)))._tag).toBe("Failure");
    }),
  );
});

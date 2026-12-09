// Daily totals per monitor, so views spanning days read one row per day instead of every check.
// The daily cron rolls up the days that ended; readers join them with today's counts from the
// monitor row. The rules (which days, which checks) are pure and tested in `rollup.ts`.
import { and, gte, inArray, lt, max, min, sql } from "drizzle-orm";
import * as Arr from "effect/Array";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { Db } from "../persistence/Database.ts";
import { checkDays, checks } from "../persistence/schema.ts";
import {
  countedToday,
  DAY,
  dayOf,
  rawFrom,
  rollupHorizon,
  rollupWindow,
  unrolledFrom,
} from "./rollup.ts";
import type { DayCount, DayTotals } from "./rollup.ts";

export interface MonitorDay extends DayTotals {
  readonly monitorId: string;
}

/** A monitor as `days` needs it: its id and today's counts, from a row the caller read anyway. */
export interface CountedMonitor extends DayCount {
  readonly id: string;
}

export class Rollups extends Context.Service<
  Rollups,
  {
    /**
     * Rolls up the days that ended and have no totals yet, oldest first and bounded per run, and
     * drops totals past their keep. Returns the time before which every check is rolled up.
     */
    readonly rollUp: (now: number) => Effect.Effect<number>;
    /**
     * Each monitor's totals per day from the day of `since`, oldest first; today included. Reads
     * one row per monitor per rolled-up day, and raw checks only for days a late rollup missed.
     */
    readonly days: (
      monitors: ReadonlyArray<CountedMonitor>,
      since: number,
    ) => Effect.Effect<ReadonlyArray<MonitorDay>>;
  }
>()("uptime-zero/checks/Rollups") {}

/** Monitor ids bound per query, under D1's 100 parameters with room for the day range. */
const IDS_PER_QUERY = 90;

// D1 binds JS numbers as REAL, so `checkedAt / DAY` would not floor: cast it.
const checkDay = sql<number>`cast(${checks.checkedAt} / ${DAY} as integer) * ${DAY}`;

const make = Effect.gen(function* () {
  const db = yield* Db;

  /** The latest rolled-up day, from the `day` index; null before the first rollup. */
  const rolledThrough = db
    .select({ day: max(checkDays.day) })
    .from(checkDays)
    .pipe(Effect.map(([row]) => row?.day ?? null));

  /** Raw checks counted per monitor and day: the same totals the rollup stores. */
  const countChecks = (from: number, to: number, monitorIds?: ReadonlyArray<string>) =>
    db
      .select({
        monitorId: checks.monitorId,
        day: checkDay.as("day"),
        // Checks made during maintenance are counted apart, never for uptime.
        total: sql<number>`count(*) - sum(${checks.maintenance})`.as("total"),
        up: sql<number>`sum(${checks.ok} and not ${checks.maintenance})`.as("up"),
        degraded: sql<number>`sum(${checks.degraded} and not ${checks.maintenance})`.as("degraded"),
        maintenance: sql<number>`sum(${checks.maintenance})`.as("maintenance"),
      })
      .from(checks)
      .where(
        and(
          gte(checks.checkedAt, from),
          lt(checks.checkedAt, to),
          monitorIds === undefined ? undefined : inArray(checks.monitorId, monitorIds),
        ),
      )
      .groupBy(checks.monitorId, sql`day`);

  const rollUp = Effect.fn("Rollups.rollUp")(function* (now: number) {
    const from = unrolledFrom(now, yield* rolledThrough);
    // The oldest check past the last rollup, from the `checkedAt` index: one row read.
    const [oldest] = yield* db
      .select({ at: min(checks.checkedAt) })
      .from(checks)
      .where(gte(checks.checkedAt, from));
    const window = rollupWindow(now, oldest?.at ?? null);
    if (window !== undefined) {
      // Upserts, so a rerun of the same days writes the same totals.
      yield* db
        .insert(checkDays)
        .select(countChecks(window.from, window.to))
        .onConflictDoUpdate({
          target: [checkDays.monitorId, checkDays.day],
          set: {
            total: sql`excluded.total`,
            up: sql`excluded.up`,
            degraded: sql`excluded.degraded`,
            maintenance: sql`excluded.maintenance`,
          },
        });
    }
    yield* db.delete(checkDays).where(lt(checkDays.day, rollupHorizon(now)));
    return window?.to ?? dayOf(now);
  }, Effect.orDie);

  const days = Effect.fn("Rollups.days")(function* (
    monitors: ReadonlyArray<CountedMonitor>,
    since: number,
  ) {
    if (monitors.length === 0) {
      return [];
    }
    const now = yield* Clock.currentTimeMillis;
    const start = dayOf(since);
    const today = dayOf(now);
    const split = rawFrom(start, yield* rolledThrough);
    // D1 binds at most 100 parameters per query, so the monitor ids go in chunks.
    const read = yield* Effect.forEach(
      Arr.chunksOf(
        monitors.map((monitor) => monitor.id),
        IDS_PER_QUERY,
      ),
      (monitorIds) =>
        Effect.all(
          [
            db
              .select({
                monitorId: checkDays.monitorId,
                day: checkDays.day,
                total: checkDays.total,
                up: checkDays.up,
                degraded: checkDays.degraded,
                maintenance: checkDays.maintenance,
              })
              .from(checkDays)
              .where(
                and(
                  gte(checkDays.day, start),
                  lt(checkDays.day, split),
                  inArray(checkDays.monitorId, monitorIds),
                ),
              ),
            split < today ? countChecks(split, today, monitorIds) : Effect.succeed([]),
          ],
          { concurrency: "unbounded" },
        ),
      { concurrency: "unbounded" },
    );
    const counted = monitors.flatMap((monitor) => {
      const totals = countedToday(monitor, now);
      return totals === undefined || totals.day < start
        ? []
        : [{ monitorId: monitor.id, ...totals }];
    });
    // Rolled-up days come before `split`, raw ones from it until today, then today's counts.
    const fromDb = read.flatMap(([rolled, missed]) => [...rolled, ...missed]);
    return [...fromDb, ...counted].sort((a, b) => a.day - b.day);
  }, Effect.orDie);

  return Rollups.of({ rollUp, days });
});

export const layer = Layer.effect(Rollups, make);

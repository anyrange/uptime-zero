// The public status page: monitors marked public, with their daily history. Anyone can read it,
// so it carries names and states only, never a URL or an error.
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { STATUS_PAGE_DAYS } from "#/contracts/status.ts";
import type { StatusPage } from "#/contracts/status.ts";

import { Db } from "../persistence/Database.ts";
import { checks, monitors } from "../persistence/schema.ts";

const DAY = 86_400_000;

export class StatusPages extends Context.Service<
  StatusPages,
  { readonly get: Effect.Effect<StatusPage> }
>()("uptime-zero/status/StatusPages") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  const get = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const since = Math.floor(now / DAY) * DAY - (STATUS_PAGE_DAYS - 1) * DAY;
    const rows = yield* db
      .select({
        id: monitors.id,
        name: monitors.name,
        status: monitors.status,
        paused: monitors.paused,
      })
      .from(monitors)
      .where(eq(monitors.public, true))
      .orderBy(asc(monitors.name));
    const days =
      rows.length === 0
        ? []
        : yield* db
            .select({
              monitorId: checks.monitorId,
              // D1 binds JS numbers as REAL, so `checkedAt / DAY` would not floor: cast it.
              day: sql<number>`cast(${checks.checkedAt} / ${DAY} as integer) * ${DAY}`.as("day"),
              total: sql<number>`count(*)`,
              up: sql<number>`sum(${checks.ok})`,
            })
            .from(checks)
            .where(
              and(
                gte(checks.checkedAt, since),
                inArray(
                  checks.monitorId,
                  rows.map((row) => row.id),
                ),
              ),
            )
            .groupBy(checks.monitorId, sql`day`)
            .orderBy(sql`day`);
    return {
      generatedAt: now,
      monitors: rows.map((row) => {
        const history = days
          .filter((day) => day.monitorId === row.id)
          .map(({ day, total, up }) => ({ day, total, up }));
        const total = history.reduce((sum, day) => sum + day.total, 0);
        const up = history.reduce((sum, day) => sum + day.up, 0);
        return { ...row, uptime: total === 0 ? null : up / total, days: history };
      }),
    };
  }).pipe(Effect.orDie, Effect.withSpan("StatusPages.get"));

  return StatusPages.of({ get });
});

export const layer = Layer.effect(StatusPages, make);

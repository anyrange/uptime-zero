// Keeps D1 inside the free plan's 5 GB: old checks and long-resolved incidents are deleted daily.
import { and, isNotNull, lt } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { STATUS_PAGE_DAYS } from "#/contracts/status.ts";

import { Db } from "../persistence/Database.ts";
import { checks, incidents } from "../persistence/schema.ts";

const DAY = 86_400_000;
/** Checks feed the status page's history and the 30-day uptime, and nothing older. */
export const CHECK_RETENTION_DAYS = STATUS_PAGE_DAYS;
export const INCIDENT_RETENTION_DAYS = 365;

export class Retention extends Context.Service<
  Retention,
  { readonly prune: (now: number) => Effect.Effect<void> }
>()("uptime-zero/checks/Retention") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  const prune = Effect.fn("Retention.prune")(function* (now: number) {
    yield* db.delete(checks).where(lt(checks.checkedAt, now - CHECK_RETENTION_DAYS * DAY));
    yield* db
      .delete(incidents)
      .where(
        and(
          isNotNull(incidents.resolvedAt),
          lt(incidents.resolvedAt, now - INCIDENT_RETENTION_DAYS * DAY),
        ),
      );
  }, Effect.orDie);

  return Retention.of({ prune });
});

export const layer = Layer.effect(Retention, make);

// Keeps D1 inside the free plan's 5 GB: once a day, checks and resolved incidents older than the
// retention settings are deleted. Checks wait until they are rolled up (`Rollups.ts`).
import { and, isNotNull, lt } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { Db } from "../persistence/Database.ts";
import { checks, incidents } from "../persistence/schema.ts";
import { Settings } from "../settings/Settings.ts";
import { DAY, pruneBefore } from "./rollup.ts";

export class Retention extends Context.Service<
  Retention,
  {
    /** Deletes what is past its retention; checks only before `rolledUntil`. */
    readonly prune: (now: number, rolledUntil: number) => Effect.Effect<void>;
  }
>()("uptime-zero/checks/Retention") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const settings = yield* Settings;

  const prune = Effect.fn("Retention.prune")(function* (now: number, rolledUntil: number) {
    const { checkRetentionDays, incidentRetentionDays } = yield* settings.get;
    yield* db
      .delete(checks)
      .where(lt(checks.checkedAt, pruneBefore(now, checkRetentionDays, rolledUntil)));
    yield* db
      .delete(incidents)
      .where(
        and(
          isNotNull(incidents.resolvedAt),
          lt(incidents.resolvedAt, now - incidentRetentionDays * DAY),
        ),
      );
  }, Effect.orDie);

  return Retention.of({ prune });
});

export const layer = Layer.effect(Retention, make);

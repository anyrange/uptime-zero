// Keeps D1 inside the free plan's 5 GB: once a day, checks and resolved incidents older than the
// retention settings are deleted.
import { and, isNotNull, lt } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { Db } from "../persistence/Database.ts";
import { checks, incidents } from "../persistence/schema.ts";
import { Settings } from "../settings/Settings.ts";

const DAY = 86_400_000;

export class Retention extends Context.Service<
  Retention,
  { readonly prune: (now: number) => Effect.Effect<void> }
>()("uptime-zero/checks/Retention") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const settings = yield* Settings;

  const prune = Effect.fn("Retention.prune")(function* (now: number) {
    const { checkRetentionDays, incidentRetentionDays } = yield* settings.get;
    yield* db.delete(checks).where(lt(checks.checkedAt, now - checkRetentionDays * DAY));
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

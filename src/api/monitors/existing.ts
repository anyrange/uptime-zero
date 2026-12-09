// What the forms that attach monitors to something (a status page, an incident, a maintenance
// window) save: the picked monitors that still exist, so one deleted while the form was open is
// skipped instead of failing the write on its foreign key.
import { inArray } from "drizzle-orm";
import * as Effect from "effect/Effect";

import type { Db } from "../persistence/Database.ts";
import { monitors } from "../persistence/schema.ts";

export const existingMonitorIds = (db: Db["Service"], ids: ReadonlyArray<string>) =>
  ids.length === 0
    ? Effect.succeed<ReadonlyArray<string>>([])
    : db
        .select({ id: monitors.id })
        .from(monitors)
        .where(inArray(monitors.id, ids))
        .pipe(
          Effect.map((rows) => rows.map((row) => row.id)),
          Effect.orDie,
        );

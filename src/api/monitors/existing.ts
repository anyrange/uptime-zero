// What the forms that attach monitors to something (a status page, an incident, a maintenance
// window, a notification channel) save: the picked monitors that still exist, so one deleted while the form was open is
// skipped instead of failing the write on its foreign key.
import { inArray } from "drizzle-orm";
import * as Effect from "effect/Effect";

import { chunksForQuery } from "../persistence/chunks.ts";
import type { Db } from "../persistence/Database.ts";
import { monitors } from "../persistence/schema.ts";

export const existingMonitorIds = (db: Db["Service"], ids: ReadonlyArray<string>) =>
  Effect.forEach(
    chunksForQuery(ids, 1),
    (chunk) => db.select({ id: monitors.id }).from(monitors).where(inArray(monitors.id, chunk)),
    { concurrency: "unbounded" },
  ).pipe(
    Effect.map((rows): ReadonlyArray<string> => rows.flat().map((row) => row.id)),
    Effect.orDie,
  );

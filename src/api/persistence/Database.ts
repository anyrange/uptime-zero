// The D1 database: the resource Alchemy deploys, and `Db`, the Drizzle client the services query.
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Drizzle from "@alchemy.run/drizzle";
import type { D1Client } from "@effect/sql-d1/D1Client";
import type { EffectSQLiteD1Database } from "drizzle-orm/effect-d1";
import type { SQLWrapper } from "drizzle-orm/sql";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";

import type { relations } from "./schema.ts";

/**
 * Generates migrations from `schema.ts` into `migrations/` (kept in git) and applies the pending
 * ones to D1 on every deploy, and to the local D1 under `alchemy dev`.
 */
export const Database = Effect.gen(function* () {
  const schema = yield* Drizzle.Schema("Schema", {
    schema: "./src/api/persistence/schema.ts",
    out: "./migrations",
    dialect: "sqlite",
  });
  return yield* Cloudflare.D1.Database("Database", { migrations: schema });
});

export class Db extends Context.Service<
  Db,
  EffectSQLiteD1Database<typeof relations> & { readonly $client: D1Client }
>()("uptime-zero/persistence/Db") {}

/** A Drizzle query that can be run in a {@link batch}. */
export interface BatchQuery extends SQLWrapper {
  toSQL(): { readonly sql: string; readonly params: ReadonlyArray<unknown> };
}

/**
 * Runs Drizzle queries as one D1 batch: one round trip, applied together or not at all. D1 has no
 * interactive transactions, so writes that must land together go through here. Answers each query's
 * rows (those of its `returning`), in order. However long, a batch is one of the 50 queries D1's free
 * plan allows per invocation.
 */
export const batch = (db: Db["Service"], queries: ReadonlyArray<BatchQuery>) =>
  db.$client
    .batch(
      queries.map((query) => {
        const { sql, params } = query.toSQL();
        return db.$client.unsafe(sql, params);
      }),
    )
    .pipe(Effect.withSpan("Db.batch"));

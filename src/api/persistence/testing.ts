// A real database for service tests: SQLite in memory behind D1's binding API, with the committed
// migrations applied, so guards, batches and constraints behave as deployed. It counts queries as
// D1 does (a batch is one) and refuses those over `maxQueries`.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";

import * as D1Client from "@effect/sql-d1/D1Client";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import * as Effect from "effect/Effect";
import * as Reactivity from "effect/reactivity/Reactivity";

import type { Db } from "./Database.ts";
import type { monitors } from "./schema.ts";
import { relations } from "./schema.ts";

const MIGRATIONS = new URL("../../../migrations/", import.meta.url);

class Statement {
  readonly #sqlite: DatabaseSync;
  readonly #count: () => void;
  readonly #sql: string;
  readonly #params: ReadonlyArray<SQLInputValue>;

  constructor(
    sqlite: DatabaseSync,
    count: () => void,
    sql: string,
    params: ReadonlyArray<SQLInputValue> = [],
  ) {
    this.#sqlite = sqlite;
    this.#count = count;
    this.#sql = sql;
    this.#params = params;
  }

  bind(...params: ReadonlyArray<SQLInputValue>) {
    return new Statement(this.#sqlite, this.#count, this.#sql, params);
  }

  /** Without counting it: the batch it is in counts once. */
  run() {
    return { success: true, results: this.#sqlite.prepare(this.#sql).all(...this.#params) };
  }

  async all() {
    this.#count();
    return this.run();
  }

  async raw() {
    this.#count();
    const statement = this.#sqlite.prepare(this.#sql);
    statement.setReturnArrays(true);
    return statement.all(...this.#params);
  }
}

export const makeTestDb = Effect.gen(function* () {
  const sqlite = new DatabaseSync(":memory:");
  for (const name of readdirSync(MIGRATIONS).sort()) {
    sqlite.exec(readFileSync(new URL(`${name}/migration.sql`, MIGRATIONS), "utf8"));
  }
  const usage = { queries: 0, maxQueries: Infinity };
  const count = () => {
    usage.queries += 1;
    if (usage.queries > usage.maxQueries) {
      throw new Error("Too many API requests by single Worker invocation");
    }
  };
  const binding = {
    prepare: (sql: string) => new Statement(sqlite, count, sql),
    batch: async (statements: ReadonlyArray<Statement>) => {
      count();
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const client = yield* D1Client.make({
    // Only the part of D1 the client uses.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions
    db: binding as unknown as D1Database,
  }).pipe(Effect.provide(Reactivity.layer));
  const db: Db["Service"] = yield* SQLiteD1Drizzle.makeWithDefaults({ relations }).pipe(
    Effect.provideService(D1Client.D1Client, client),
  );
  return { db, usage };
});

/** A monitor's row, up and due at 0. */
export const monitorRow = (
  id: string,
  overrides: Partial<typeof monitors.$inferInsert> = {},
): typeof monitors.$inferInsert => ({
  id,
  name: id,
  url: "",
  method: "GET",
  intervalMinutes: 5,
  timeoutMs: 1000,
  status: "up",
  createdAt: 0,
  updatedAt: 0,
  ...overrides,
});

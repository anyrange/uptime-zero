// A monitor's expiry checks as the admin reads them, from the rows the daily run writes.
import { and, eq, or } from "drizzle-orm";
import * as Effect from "effect/Effect";

import type { ExpiryCheck, ProbeConfig } from "#/contracts/monitors.ts";

import type { Db } from "../persistence/Database.ts";
import { expiryChecks } from "../persistence/schema.ts";
import { expiryTargets } from "./rule.ts";

/** One per target the monitor watches; a target not checked yet has no row, and no date. */
export const expiryChecksFor = (db: Db["Service"], config: ProbeConfig) => {
  const targets = expiryTargets(config);
  if (targets.length === 0) {
    return Effect.succeed<ReadonlyArray<ExpiryCheck>>([]);
  }
  return db
    .select()
    .from(expiryChecks)
    .where(
      or(
        ...targets.map(({ kind, target }) =>
          and(eq(expiryChecks.kind, kind), eq(expiryChecks.target, target)),
        ),
      ),
    )
    .pipe(
      Effect.map((rows) =>
        targets.map(({ kind, target }): ExpiryCheck => {
          const row = rows.find(
            (candidate) => candidate.kind === kind && candidate.target === target,
          );
          return {
            kind,
            target,
            expiresAt: row?.expiresAt ?? null,
            detail: row?.detail ?? null,
            error: row?.error ?? null,
            checkedAt: row === undefined || row.checkedAt === 0 ? null : row.checkedAt,
          };
        }),
      ),
    );
};

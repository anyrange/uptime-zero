// Read-only API tokens: the admin creates and revokes them on the settings page, and tools send one
// as a bearer token to the JSON API (/api/v1/) and the MCP endpoint (/mcp). A token reads; nothing
// accepts one for a change (`readonly/http.ts`).
import { desc, eq } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { ApiTokenNotFound } from "#/contracts/access.ts";
import type { ApiToken, CreatedApiToken } from "#/contracts/access.ts";

import { Db } from "../persistence/Database.ts";
import { apiTokens } from "../persistence/schema.ts";
import { hashToken, isStale, makeToken, tokenPrefix } from "./token.ts";

type TokenRow = typeof apiTokens.$inferSelect;

const toApiToken = (row: TokenRow): ApiToken => ({
  id: row.id,
  name: row.name,
  prefix: row.prefix,
  createdAt: row.createdAt,
  lastUsedAt: row.lastUsedAt,
});

export class ApiTokens extends Context.Service<
  ApiTokens,
  {
    /** Newest first. */
    readonly list: Effect.Effect<ReadonlyArray<ApiToken>>;
    readonly create: (name: string) => Effect.Effect<CreatedApiToken>;
    readonly revoke: (id: string) => Effect.Effect<void, ApiTokenNotFound>;
    /** Whether `token` is a live token; notes when it was used. */
    readonly authenticate: (token: string) => Effect.Effect<boolean>;
  }
>()("uptime-zero/tokens/ApiTokens") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  const list = db
    .select()
    .from(apiTokens)
    .orderBy(desc(apiTokens.createdAt))
    .pipe(
      Effect.map((rows) => rows.map(toApiToken)),
      Effect.orDie,
      Effect.withSpan("ApiTokens.list"),
    );

  const create = Effect.fn("ApiTokens.create")(function* (name: string) {
    const secret = makeToken();
    const row: TokenRow = {
      id: crypto.randomUUID(),
      name,
      prefix: tokenPrefix(secret),
      hash: yield* hashToken(secret),
      createdAt: yield* Clock.currentTimeMillis,
      lastUsedAt: null,
    };
    yield* db.insert(apiTokens).values(row).pipe(Effect.orDie);
    return { token: toApiToken(row), secret };
  });

  const revoke = Effect.fn("ApiTokens.revoke")(function* (id: string) {
    const deleted = yield* db
      .delete(apiTokens)
      .where(eq(apiTokens.id, id))
      .returning({ id: apiTokens.id })
      .pipe(Effect.orDie);
    if (deleted.length === 0) {
      return yield* new ApiTokenNotFound({ id });
    }
  });

  const authenticate = Effect.fn("ApiTokens.authenticate")(function* (token: string) {
    const hash = yield* hashToken(token);
    const [row] = yield* db
      .select({ id: apiTokens.id, lastUsedAt: apiTokens.lastUsedAt })
      .from(apiTokens)
      .where(eq(apiTokens.hash, hash))
      .pipe(Effect.orDie);
    if (row === undefined) {
      return false;
    }
    const now = yield* Clock.currentTimeMillis;
    if (isStale(row.lastUsedAt, now)) {
      yield* db
        .update(apiTokens)
        .set({ lastUsedAt: now })
        .where(eq(apiTokens.id, row.id))
        .pipe(Effect.orDie);
    }
    return true;
  });

  return ApiTokens.of({ list, create, revoke, authenticate });
});

export const layer = Layer.effect(ApiTokens, make);

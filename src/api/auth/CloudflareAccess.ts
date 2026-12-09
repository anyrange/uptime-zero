// Cloudflare Access sign-in, off until the admin names an Access application on the settings page.
// Access puts a JWT on each request it lets in (the `Cf-Access-Jwt-Assertion` header, and the
// `CF_Authorization` cookie); a valid one, signed by the team's key for that application, is the
// admin. It is one more way in: the password always works, and a wrong setting, an outage of the
// team's key endpoint or a bad token only fails to sign someone in.
//
// The team's public keys are kept in memory for the isolate's life and in the Cache API, so most
// requests verify without a subrequest. A token signed by a key not in the cache refetches them,
// at most once a minute: Access rotates keys every six weeks.
import { eq } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Cookies from "effect/http/Cookies";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import type { CloudflareAccess as AccessSettings } from "#/contracts/access.ts";

import { Db } from "../persistence/Database.ts";
import { cloudflareAccess } from "../persistence/schema.ts";
import * as Jwt from "./jwt.ts";

const ROW_ID = 1;
export const ASSERTION_HEADER = "cf-access-jwt-assertion";
export const ACCESS_COOKIE = "CF_Authorization";

const KEYS_TTL_MS = 60 * 60 * 1000;
const REFETCH_AFTER_MS = 60 * 1000;
const CACHE_NAME = "access-certs";

export const certsUrl = (teamDomain: string) => `https://${teamDomain}/cdn-cgi/access/certs`;
export const issuer = (teamDomain: string) => `https://${teamDomain}`;

/** The Access token on a request: the header Access adds, or else its cookie. */
export function accessToken(headers: Readonly<Record<string, string | undefined>>) {
  return headers[ASSERTION_HEADER] ?? Cookies.parseHeader(headers.cookie ?? "")[ACCESS_COOKIE];
}

interface CachedKeys {
  readonly keys: ReadonlyArray<Jwt.Jwk>;
  readonly fetchedAt: number;
}

/** Per isolate: Workers reuse an isolate for many requests, and its memory costs nothing to read. */
const memory = new Map<string, CachedKeys>();

export class CloudflareAccess extends Context.Service<
  CloudflareAccess,
  {
    readonly get: Effect.Effect<AccessSettings | null>;
    readonly set: (value: AccessSettings | null) => Effect.Effect<AccessSettings | null>;
    /**
     * Whether the request carries a valid Access token for the configured application. Reads
     * nothing when it carries none.
     */
    readonly admits: (
      headers: Readonly<Record<string, string | undefined>>,
    ) => Effect.Effect<boolean>;
  }
>()("uptime-zero/auth/CloudflareAccess") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const http = yield* HttpClient.HttpClient;

  const get = Effect.gen(function* () {
    const [row] = yield* db.select().from(cloudflareAccess).where(eq(cloudflareAccess.id, ROW_ID));
    return row === undefined ? null : { teamDomain: row.teamDomain, aud: row.aud };
  }).pipe(Effect.orDie, Effect.withSpan("CloudflareAccess.get"));

  const set = Effect.fn("CloudflareAccess.set")(function* (value: AccessSettings | null) {
    if (value === null) {
      yield* db.delete(cloudflareAccess).pipe(Effect.orDie);
      return null;
    }
    const now = yield* Clock.currentTimeMillis;
    yield* db
      .insert(cloudflareAccess)
      .values({ id: ROW_ID, ...value, updatedAt: now })
      .onConflictDoUpdate({ target: cloudflareAccess.id, set: { ...value, updatedAt: now } })
      .pipe(Effect.orDie);
    return value;
  });

  /** The keys from the zone cache, or else from the team, then cached for an hour. */
  const fetchKeys = Effect.fn("CloudflareAccess.fetchKeys")(function* (
    teamDomain: string,
    fresh: boolean,
  ) {
    const url = certsUrl(teamDomain);
    const cache = yield* Effect.tryPromise(() => caches.open(CACHE_NAME)).pipe(Effect.option);
    if (!fresh && Option.isSome(cache)) {
      const hit = yield* Effect.tryPromise(() => cache.value.match(url)).pipe(Effect.option);
      if (Option.isSome(hit) && hit.value !== undefined) {
        const cached = hit.value;
        const body = yield* Effect.tryPromise(() => cached.json()).pipe(Effect.option);
        const keys = Option.flatMap(body, Schema.decodeUnknownOption(Jwt.JwkSet));
        if (Option.isSome(keys)) {
          return keys.value.keys;
        }
      }
    }
    const response = yield* http.get(url).pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));
    const body = yield* response.json;
    const { keys } = yield* Schema.decodeUnknownEffect(Jwt.JwkSet)(body);
    if (Option.isSome(cache)) {
      yield* Effect.tryPromise(() =>
        cache.value.put(
          url,
          new Response(JSON.stringify({ keys }), {
            headers: {
              "content-type": "application/json",
              "cache-control": `max-age=${KEYS_TTL_MS / 1000}`,
            },
          }),
        ),
      ).pipe(Effect.ignore);
    }
    return keys;
  });

  const keysFor = Effect.fn("CloudflareAccess.keysFor")(function* (
    teamDomain: string,
    fresh: boolean,
  ) {
    const now = yield* Clock.currentTimeMillis;
    const held = memory.get(teamDomain);
    if (held !== undefined) {
      const age = now - held.fetchedAt;
      // A refetch for an unknown key only once a minute, so made-up `kid`s cannot spend the
      // subrequest budget.
      if (age < KEYS_TTL_MS && (!fresh || age < REFETCH_AFTER_MS)) {
        return held.keys;
      }
    }
    const keys = yield* fetchKeys(teamDomain, fresh);
    memory.set(teamDomain, { keys, fetchedAt: now });
    return keys;
  });

  const admits = Effect.fn("CloudflareAccess.admits")(
    function* (headers: Readonly<Record<string, string | undefined>>) {
      const token = accessToken(headers);
      if (token === undefined) {
        return false;
      }
      const settings = yield* get;
      if (settings === null) {
        return false;
      }
      const now = yield* Clock.currentTimeMillis;
      const check = (keys: ReadonlyArray<Jwt.Jwk>) =>
        Jwt.verify(token, {
          keys,
          audience: settings.aud,
          issuer: issuer(settings.teamDomain),
          now,
        });
      let verdict = yield* check(yield* keysFor(settings.teamDomain, false));
      if (!verdict.valid && verdict.reason === "unknown-key") {
        verdict = yield* check(yield* keysFor(settings.teamDomain, true));
      }
      if (!verdict.valid) {
        yield* Effect.logInfo("Cloudflare Access token rejected", { reason: verdict.reason });
      }
      return verdict.valid;
    },
    // Never lock anyone out of the password: any failure here is "not signed in by Access".
    (effect) =>
      effect.pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("Cloudflare Access check failed", cause).pipe(Effect.as(false)),
        ),
      ),
  );

  return CloudflareAccess.of({ get, set, admits });
});

export const layer = Layer.effect(CloudflareAccess, make);

// The public ping URL: `GET`, `POST` or `HEAD` `/ping/<token>` reports a run, `/ping/<token>/fail`
// a failed one. The token is the only credential, so the route needs no session. A per-token rate
// limit turns away a flood before it reaches D1: each accepted ping writes two rows, against the
// free plan's 100,000 a day.
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import { Heartbeats } from "./Heartbeats.ts";
import { parsePingPath } from "./heartbeat.ts";

/** Counts pings per token; `false` once the token is over its limit. */
export type PingLimiter = (token: string) => Effect.Effect<boolean>;

const PING_METHODS = new Set(["GET", "POST", "HEAD"]);

const text = (body: string, status: number, headers: Record<string, string> = {}) =>
  HttpServerResponse.text(body, { status, headers });

const handle = (heartbeats: Heartbeats["Service"], allowPing: PingLimiter) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    if (!PING_METHODS.has(request.method)) {
      return text("Method not allowed", 405);
    }
    const ping = parsePingPath(new URL(request.url, "http://localhost").pathname);
    if (ping === undefined) {
      return text("Not found", 404);
    }
    if (!(yield* allowPing(ping.token))) {
      // `curl --retry` waits this long before it pings again.
      return text("Too many pings", 429, { "retry-after": "60" });
    }
    const now = yield* Clock.currentTimeMillis;
    return (yield* heartbeats.ping(ping.token, ping.outcome, now))
      ? text("OK", 200)
      : text("Not found", 404);
  });

export const layerRoutes = (allowPing: PingLimiter) =>
  Layer.unwrap(
    Effect.gen(function* () {
      // Taken when the routes are built, so the handler needs nothing beyond the request.
      const heartbeats = yield* Heartbeats;
      return HttpRouter.add("*", "/ping/*", handle(heartbeats, allowPing));
    }),
  );

// The alerts the provider tests send, and the JSON a built request carries.
import type * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Schema from "effect/Schema";

import type { AlertEvent } from "../message.ts";

export const monitor = { id: "m1", name: "API", url: "https://api.example.com" };

export const down = {
  kind: "status",
  monitor,
  status: "down",
  at: Date.UTC(2026, 11, 8, 12),
  cause: "HTTP 503",
} satisfies AlertEvent;

export const up = { ...down, status: "up", cause: null } satisfies AlertEvent;

const DAY = 86_400_000;
const raisedAt = Date.UTC(2026, 11, 9, 0, 10);

/** A certificate 13.5 days from expiry, on a monitor with a URL. */
export const expiring = {
  kind: "expiring",
  monitor,
  expiry: { kind: "certificate", target: "api.example.com:443", expiresAt: raisedAt + 13.5 * DAY },
  at: raisedAt,
} satisfies AlertEvent;

/** A domain that expired a day ago, on a monitor without a URL. */
export const domainExpired = {
  kind: "expiring",
  monitor: { ...monitor, url: null },
  expiry: { kind: "domain", target: "example.com", expiresAt: raisedAt - DAY },
  at: raisedAt,
} satisfies AlertEvent;

const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

export const jsonBody = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? decodeJson(new TextDecoder().decode(request.body.body))
    : undefined;

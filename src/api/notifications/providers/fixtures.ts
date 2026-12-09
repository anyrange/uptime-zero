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

const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

export const jsonBody = (request: HttpClientRequest.HttpClientRequest) =>
  request.body._tag === "Uint8Array"
    ? decodeJson(new TextDecoder().decode(request.body.body))
    : undefined;

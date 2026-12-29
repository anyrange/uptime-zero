// The token-authenticated, read-only HTTP surface: the JSON API under `/api/v1/` and the MCP
// endpoint at `/mcp`. Both take `Authorization: Bearer <token>` (an API token from the settings
// page) and only read: the JSON API answers GET alone, and every MCP tool is a read. A per-address
// rate limit turns away a flood before it reaches D1.
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import type { MonitorNotFound } from "#/contracts/monitors.ts";

import { limitBody, MAX_SMALL_BODY } from "../bodyLimit.ts";
import { ApiTokens } from "../tokens/ApiTokens.ts";
import { bearerToken } from "../tokens/token.ts";
import * as Mcp from "./mcp.ts";
import { ReadApi } from "./ReadApi.ts";
import { tools } from "./tools.ts";

/** Counts requests per client address; `false` once the address is over its limit. */
export type ApiLimiter = (key: string) => Effect.Effect<boolean>;

export const API_PREFIX = "/api/v1/";
export const MCP_PATH = "/mcp";

export type ApiRoute =
  | { readonly resource: "status" | "monitors" | "outages" | "incidents" }
  | { readonly resource: "monitor"; readonly id: string };

/** What a path under `/api/v1/` asks for; `undefined` for anything else. */
export function parseApiPath(pathname: string): ApiRoute | undefined {
  const match = /^\/api\/v1\/([a-z]+)(?:\/([A-Za-z0-9-]+))?\/?$/.exec(pathname);
  const [, resource, id] = match ?? [];
  if (resource === "monitors" && id !== undefined) {
    return { resource: "monitor", id };
  }
  if (id !== undefined) {
    return undefined;
  }
  return resource === "status" ||
    resource === "monitors" ||
    resource === "outages" ||
    resource === "incidents"
    ? { resource }
    : undefined;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  HttpServerResponse.text(JSON.stringify(body), {
    status,
    contentType: "application/json; charset=utf-8",
    headers: { "cache-control": "no-store", ...headers },
  });

const apiError = (status: number, message: string, headers?: Record<string, string>) =>
  json({ error: message }, status, headers);

export const layerRoutes = (allowRequest: ApiLimiter) =>
  Layer.unwrap(
    Effect.gen(function* () {
      // Taken when the routes are built, so handlers need nothing beyond the request.
      const tokens = yield* ApiTokens;
      const readApi = yield* ReadApi;

      /** `undefined` when the request may go on; otherwise the answer that turns it away. */
      const refuse = (request: HttpServerRequest.HttpServerRequest) =>
        Effect.gen(function* () {
          if (!(yield* allowRequest(request.headers["cf-connecting-ip"] ?? "unknown"))) {
            return apiError(429, "Too many requests. Wait a minute and try again.", {
              "retry-after": "60",
            });
          }
          const token = bearerToken(request.headers.authorization);
          if (token === undefined || !(yield* tokens.authenticate(token))) {
            return apiError(401, "A valid API token is required.", {
              "www-authenticate": 'Bearer realm="uptime-zero"',
            });
          }
          return undefined;
        });

      const answer = (route: ApiRoute): Effect.Effect<unknown, MonitorNotFound> => {
        switch (route.resource) {
          case "status":
            return readApi.status;
          case "monitors":
            return readApi.monitors;
          case "outages":
            return readApi.outages;
          case "incidents":
            return readApi.incidents;
          case "monitor":
            return readApi.monitor(route.id);
        }
      };

      const api = Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        if (request.method !== "GET") {
          return apiError(405, "The API is read-only.", { allow: "GET" });
        }
        const route = parseApiPath(new URL(request.url, "http://localhost").pathname);
        if (route === undefined) {
          return apiError(404, "Not found.");
        }
        const refusal = yield* refuse(request);
        if (refusal !== undefined) {
          return refusal;
        }
        return yield* answer(route).pipe(
          Effect.map((body) => json(body)),
          Effect.catchTag("MonitorNotFound", () =>
            Effect.succeed(apiError(404, "No monitor has that id.")),
          ),
        );
      });

      const mcp = Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const refusal = yield* refuse(request);
        if (refusal !== undefined) {
          return refusal;
        }
        const text = yield* request.text.pipe(Effect.orElseSucceed(() => ""));
        let body: unknown;
        try {
          body = JSON.parse(text);
        } catch {
          body = undefined;
        }
        const response = yield* Mcp.handle(
          {
            method: request.method,
            headers: request.headers,
            body,
            origin: new URL(request.originalUrl).origin,
          },
          tools,
        ).pipe(Effect.provideService(ReadApi, readApi));
        return response.body === undefined
          ? HttpServerResponse.empty({
              status: response.status,
              headers: response.status === 405 ? { allow: "POST" } : {},
            })
          : json(response.body, response.status);
      }).pipe(limitBody(MAX_SMALL_BODY));

      return Layer.mergeAll(
        HttpRouter.add("*", `${API_PREFIX}*`, api),
        HttpRouter.add("*", MCP_PATH, mcp),
      );
    }),
  );

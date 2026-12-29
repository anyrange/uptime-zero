// A status page's public files: `GET /api/status/<slug>/feed.xml`, `badge.svg` and `summary.json`.
// Feed readers and README badges poll them, so each answer, a 404 included, may be cached for a
// minute, and the Worker keeps it in Cloudflare's cache: a busy badge costs one render, and its D1
// reads, per minute per data centre. The Cache API does nothing on workers.dev, so there only
// browsers and feed readers cache them. A file reads the page's snapshot: its monitors, incidents
// and maintenance, never history.
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import { STATUS_PAGE_FILES, StatusPageSlug } from "#/contracts/status.ts";

import { statusBadge } from "./badge.ts";
import { renderFeed } from "./feed.ts";
import { StatusPages } from "./StatusPages.ts";
import type { StatusSnapshot } from "./StatusPages.ts";
import { toSummary } from "./summary.ts";

/** How long anyone may keep an answer, in seconds: the app's own refresh interval. */
export const MAX_AGE = 60;

const isSlug = Schema.is(StatusPageSlug);

/** The page and file name a path asks for; `undefined` when it cannot be a page's file. */
export function parseFilePath(
  pathname: string,
): { readonly slug: string; readonly file: string } | undefined {
  const match = /^\/api\/status\/([^/]+)\/([^/]+)$/.exec(pathname);
  const slug = match?.[1];
  const file = match?.[2];
  return slug !== undefined && file !== undefined && isSlug(slug) ? { slug, file } : undefined;
}

interface Rendered {
  readonly body: string;
  readonly contentType: string;
}

/** Each file by its name: how it is made from the page's snapshot. */
const FILES = new Map<string, (snapshot: StatusSnapshot, origin: string) => Rendered>([
  [
    STATUS_PAGE_FILES.feed,
    (snapshot, origin) => ({
      body: renderFeed(snapshot, origin),
      contentType: "application/rss+xml; charset=utf-8",
    }),
  ],
  [
    STATUS_PAGE_FILES.badge,
    (snapshot) => ({ body: statusBadge(snapshot), contentType: "image/svg+xml; charset=utf-8" }),
  ],
  [
    STATUS_PAGE_FILES.summary,
    (snapshot, origin) => ({
      body: JSON.stringify(toSummary(snapshot, origin)),
      contentType: "application/json; charset=utf-8",
    }),
  ],
]);

const headers = {
  "cache-control": `public, max-age=${MAX_AGE}`,
  // Other sites may read the summary and show the badge.
  "access-control-allow-origin": "*",
};

/** Runs an effect after the response is sent: the Worker's `waitUntil`. */
export type Background = (effect: Effect.Effect<void>) => Effect.Effect<void>;

/** A named cache: the same zone cache as `caches.default`, which the DOM types lack. */
const CACHE_NAME = "status-files";

/** Answers from Cloudflare's cache, or responds and stores the answer once it is sent. */
const cached = (
  key: string,
  background: Background,
  respond: Effect.Effect<HttpServerResponse.HttpServerResponse>,
) =>
  Effect.gen(function* () {
    const cache = yield* Effect.promise(() => caches.open(CACHE_NAME));
    const hit = yield* Effect.promise(() => cache.match(key));
    if (hit !== undefined) {
      return HttpServerResponse.fromWeb(hit);
    }
    const response = HttpServerResponse.toWeb(yield* respond);
    yield* background(Effect.promise(() => cache.put(key, response.clone())));
    return HttpServerResponse.fromWeb(response);
  });

const notFound = () => HttpServerResponse.text("Not found", { status: 404, headers });

const respond = (statusPages: StatusPages["Service"], url: URL) => {
  const target = parseFilePath(url.pathname);
  const render = target === undefined ? undefined : FILES.get(target.file);
  if (target === undefined || render === undefined) {
    return Effect.succeed(notFound());
  }
  return statusPages.snapshot(target.slug).pipe(
    Effect.map((snapshot) => {
      const { body, contentType } = render(snapshot, url.origin);
      return HttpServerResponse.text(body, { headers, contentType });
    }),
    Effect.catchTag("StatusPageNotFound", () => Effect.succeed(notFound())),
  );
};

const handle = (statusPages: StatusPages["Service"], background: Background) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const url = new URL(request.originalUrl);
    // Without the query, which no file reads: a made-up one must not skip the cache.
    return yield* cached(`${url.origin}${url.pathname}`, background, respond(statusPages, url));
  });

export const layerRoutes = (background: Background) =>
  Layer.unwrap(
    Effect.gen(function* () {
      // Taken when the routes are built, so the handler needs nothing beyond the request.
      const statusPages = yield* StatusPages;
      return HttpRouter.add("GET", "/api/status/*", handle(statusPages, background));
    }),
  );

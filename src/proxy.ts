// The Web worker's code. It runs only for /rpc/, /auth/*, /ping/*, /api/status/*, /api/v1/* and
// /mcp (alchemy.run.ts) and hands each request, headers and cookies included, to the private Api
// worker. The browser stays same-origin: no CORS, and the session cookie can be `SameSite=Strict`.
//
// A status page's public files (feed, badge, summary) are polled by feed readers and READMEs, so
// their answers are kept in Cloudflare's cache for as long as the Api's `Cache-Control` allows (a
// minute): a busy badge costs one Api call, and its D1 reads, per minute per data centre. The
// Cache API does nothing on workers.dev, so there only browsers and feed readers cache them. The
// token API under /api/v1/ is per caller and never cached.
import type { WebEnv } from "../alchemy.run.ts";

const CACHED = "/api/status/";

/** A named cache: the same zone cache as `caches.default`, which the DOM types lack. */
const CACHE_NAME = "status-files";

export default {
  fetch: async (request, env, ctx) => {
    if (request.method !== "GET" || !new URL(request.url).pathname.startsWith(CACHED)) {
      return env.API.fetch(request);
    }
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached !== undefined) {
      return cached;
    }
    const response = await env.API.fetch(request);
    ctx.waitUntil(cache.put(request, response.clone()));
    return response;
  },
} satisfies ExportedHandler<WebEnv>;

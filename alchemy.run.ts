// The whole deployment: the D1 database, the private Api worker and the Web worker that serves the
// app and forwards its API calls. `vp run deploy` deploys it, `vp run dev` runs it locally.
//
// State lives in the Cloudflare account itself (`Cloudflare.state()`), so CI and a maintainer's
// machine see the same deployment. Each stage (`--stage`, default `dev_$USER`) is its own copy.
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Drizzle from "@alchemy.run/drizzle";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import Api from "./src/api/Api.ts";

export class Web extends Cloudflare.Website.Vite<Web>()("Web", {
  // Only these paths run the worker (src/proxy.ts); every other request is a static file, or the
  // app's index.html, served without running it. Static requests are free and unmetered.
  // `/ping/*` is the public heartbeat URL that jobs call; `/api/status/*` holds each status page's
  // feed, badge and summary; `/api/v1/*` and `/mcp` are the read-only API and MCP endpoint that
  // API tokens open.
  main: "./src/proxy.ts",
  assets: {
    runWorkerFirst: ["/rpc/", "/auth/*", "/ping/*", "/api/status/*", "/api/v1/*", "/mcp"],
    notFoundHandling: "single-page-application",
  },
  compatibility: { date: "2026-11-01" },
  // An install's own hostname (`DOMAIN=status.example.com` in `.env`), attached as a Cloudflare
  // custom domain; its zone must be in the same account. Without it the site is on workers.dev.
  domain: Config.String("DOMAIN").pipe(Config.withDefault(null)),
  // The Worker's name (`WORKER_NAME=uptime` in `.env`), which sets its workers.dev hostname:
  // `<name>.<account-subdomain>.workers.dev`. Without it Alchemy derives one from the stage.
  name: Config.String("WORKER_NAME").pipe(Config.withDefault(undefined)),
  env: { API: Api },
}) {}

export type WebEnv = Cloudflare.InferEnv<typeof Web>;

export default Alchemy.Stack(
  "UptimeZero",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), Drizzle.providers()),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const web = yield* Web;
    return { url: web.url };
  }),
);

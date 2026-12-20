// The app's one Worker. Cloudflare serves the built SPA from its static assets without running it;
// the Worker runs for the RPC server, sign-in (password or Cloudflare Access), heartbeat pings,
// status pages' public files (feed, badge and summary), the token-authenticated read-only API and
// MCP endpoint, and the crons that probe monitors, mark late heartbeats, send alerts, prune history
// and check domain and certificate expiry.
//
// What runs once, at Construction (deploy and Worker start), is the outer generator: it declares
// the bindings, secrets and crons. `fetch` and the cron handlers run per event; Cloudflare forbids
// reusing I/O across events, so each builds its layers again.
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Drizzle from "@alchemy.run/drizzle";
import * as Alchemy from "alchemy";
import { Build } from "alchemy/Command";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpRouter from "effect/http/HttpRouter";
import * as RpcSerialization from "effect/rpc/RpcSerialization";
import * as RpcServer from "effect/rpc/RpcServer";

import { Rpcs } from "#/contracts/rpc.ts";

import * as CloudflareAccess from "./auth/CloudflareAccess.ts";
import * as AuthHttp from "./auth/http.ts";
import * as Session from "./auth/Session.ts";
import * as Probe from "./checks/Probe.ts";
import * as Recorder from "./checks/Recorder.ts";
import * as Retention from "./checks/Retention.ts";
import * as Rollups from "./checks/Rollups.ts";
import * as Scheduler from "./checks/Scheduler.ts";
import * as Expiry from "./expiry/Expiry.ts";
import * as Heartbeats from "./heartbeats/Heartbeats.ts";
import * as Maintenance from "./maintenance/Maintenance.ts";
import * as Monitors from "./monitors/Monitors.ts";
import * as PingHttp from "./heartbeats/http.ts";
import * as Notifications from "./notifications/Notifications.ts";
import { Database, Db } from "./persistence/Database.ts";
import { relations } from "./persistence/schema.ts";
import { layerHandlers } from "./rpc.ts";
import * as Settings from "./settings/Settings.ts";
import * as Sockets from "./sockets/Sockets.ts";
import * as StatusHttp from "./status/http.ts";
import * as StatusPages from "./status/StatusPages.ts";
import * as Incidents from "./incidents/Incidents.ts";
import * as ReadonlyHttp from "./readonly/http.ts";
import * as ReadApi from "./readonly/ReadApi.ts";
import * as ApiTokens from "./tokens/ApiTokens.ts";

/** Signs session cookies. Minted once per stage and kept in Alchemy's state. */
const SessionSecret = Alchemy.makeRandom("SessionSecret", { bytes: 32 });

export default class App extends Cloudflare.Worker<App>()(
  "App",
  Effect.gen(function* () {
    // The SPA. Rebuilt only when a file it could depend on changes (Alchemy hashes the inputs).
    const client = yield* Build("Client", { command: "vp build", outdir: "dist" });
    return {
      main: import.meta.filename,
      compatibility: { date: "2026-11-01", flags: ["nodejs_compat"] },
      // The Worker's name (`WORKER_NAME=uptime-zero` in `.env`), which sets its workers.dev
      // hostname: `<name>.<account-subdomain>.workers.dev`. Without it Alchemy derives one from
      // the stage.
      name: Config.String("WORKER_NAME").pipe(Config.withDefault(undefined)),
      // An install's own hostname (`DOMAIN=status.example.com` in `.env`), attached as a
      // Cloudflare custom domain; its zone must be in the same account. Without it the site is on
      // workers.dev.
      domain: Config.String("DOMAIN").pipe(Config.withDefault(null)),
      // Only these paths run the Worker; every other request is a static file, or the app's
      // index.html, served without running it. Static requests are free and unmetered. `/ping/*`
      // is the public heartbeat URL that jobs call; `/api/status/*` holds each status page's feed,
      // badge and summary; `/api/v1/*` and `/mcp` are the read-only API and MCP endpoint that API
      // tokens open.
      assets: {
        directory: client.outdir,
        hash: client.hash.output,
        runWorkerFirst: ["/rpc/", "/auth/*", "/ping/*", "/api/status/*", "/api/v1/*", "/mcp"],
        notFoundHandling: "single-page-application",
      },
      observability: { enabled: true },
    };
  }),
  Effect.gen(function* () {
    const d1 = yield* Cloudflare.D1.QueryDatabase(yield* Database);
    const db = yield* Drizzle.D1(d1, { relations });
    const password = yield* Config.Redacted("ADMIN_PASSWORD");
    // An Output: its value is read when the session layer is built, per event.
    const secret = yield* yield* SessionSecret;
    const loginLimit = yield* Cloudflare.RateLimit("LOGIN_RATE_LIMIT", {
      // Any number unique within the Cloudflare account.
      namespaceId: 7201,
      simple: { limit: 10, period: 60 },
    });
    // Per ping token. A job pings at most once a minute; this leaves room for retries and a
    // `/fail` while capping a leaked token at about 29,000 rows written a day.
    const pingLimit = yield* Cloudflare.RateLimit("PING_RATE_LIMIT", {
      namespaceId: 7202,
      simple: { limit: 10, period: 60 },
    });
    // Per client address, for the token API and MCP: a dashboard polling every few seconds or an
    // assistant calling a burst of tools fits; a flood is turned away before it reaches D1.
    const apiLimit = yield* Cloudflare.RateLimit("API_RATE_LIMIT", {
      namespaceId: 7203,
      simple: { limit: 60, period: 60 },
    });

    const layerDb = Layer.succeed(Db, db);
    const runtime: Alchemy.BaseRuntimeContext = yield* Cloudflare.Worker;
    const layerSession = Layer.effect(
      Session.Session,
      Effect.gen(function* () {
        return yield* Session.make({ secret: yield* secret, password });
      }),
    );

    // Checks and late heartbeats first, then alerts, so a status change found this minute is
    // announced this minute. Which monitors are in maintenance is one small query for both.
    yield* Cloudflare.Workers.cron("* * * * *", (controller) =>
      Effect.gen(function* () {
        const scheduler = yield* Scheduler.Scheduler;
        const heartbeats = yield* Heartbeats.Heartbeats;
        const maintenance = yield* Maintenance.Maintenance;
        const notifications = yield* Notifications.Notifications;
        const now = controller.scheduledTime;
        const inMaintenance = yield* maintenance.monitorsIn(now);
        yield* scheduler.runDue(now, inMaintenance);
        yield* heartbeats.markLate(now, inMaintenance);
        yield* notifications.deliverDue(now);
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            Scheduler.layer.pipe(Layer.provide(Probe.layer.pipe(Layer.provide(Sockets.layer)))),
            Heartbeats.layer,
            Maintenance.layer,
            Notifications.layer,
          ).pipe(
            Layer.provide(Recorder.layer),
            Layer.provide(Maintenance.layer),
            Layer.provide(FetchHttpClient.layer),
            Layer.provide(layerDb),
          ),
        ),
      ),
    );

    // Just after midnight UTC, so readers count raw checks of the day that ended for minutes, not
    // hours (`Rollups.days`). Ten minutes leave the last run of the day, retries included, time
    // to write its checks. Roll up first: pruning deletes only checks already rolled up. Then the
    // expiry check, the run's only subrequests; its alerts go out with the next minute's run.
    yield* Cloudflare.Workers.cron("10 0 * * *", (controller) =>
      Effect.gen(function* () {
        const rollups = yield* Rollups.Rollups;
        const retention = yield* Retention.Retention;
        const expiry = yield* Expiry.Expiry;
        const rolledUntil = yield* rollups.rollUp(controller.scheduledTime);
        yield* retention.prune(controller.scheduledTime, rolledUntil);
        yield* expiry.checkDue(controller.scheduledTime);
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            Rollups.layer,
            Retention.layer.pipe(Layer.provide(Settings.layer)),
            Expiry.layer.pipe(Layer.provide(Layer.mergeAll(FetchHttpClient.layer, Sockets.layer))),
          ).pipe(Layer.provide(layerDb)),
        ),
      ),
    );

    const background: StatusHttp.Background = (effect) =>
      Cloudflare.waitUntil(effect).pipe(Effect.provideService(Alchemy.RuntimeContext, runtime));

    const allowLogin: AuthHttp.LoginLimiter = (key) =>
      loginLimit.limit({ key }).pipe(
        Effect.map((result) => result.success),
        Effect.provideService(Alchemy.RuntimeContext, runtime),
        // A limiter outage must not lock the owner out.
        Effect.catch((error) =>
          Effect.logWarning("Login rate limiter unavailable", { error: error.message }).pipe(
            Effect.as(true),
          ),
        ),
      );

    const allowPing: PingHttp.PingLimiter = (token) =>
      pingLimit.limit({ key: token }).pipe(
        Effect.map((result) => result.success),
        Effect.provideService(Alchemy.RuntimeContext, runtime),
        // A limiter outage must not turn a working job's pings into missed ones.
        Effect.catch((error) =>
          Effect.logWarning("Ping rate limiter unavailable", { error: error.message }).pipe(
            Effect.as(true),
          ),
        ),
      );

    const allowApiRequest: ReadonlyHttp.ApiLimiter = (key) =>
      apiLimit.limit({ key }).pipe(
        Effect.map((result) => result.success),
        Effect.provideService(Alchemy.RuntimeContext, runtime),
        // The token still has to be valid; a limiter outage only drops the flood protection.
        Effect.catch((error) =>
          Effect.logWarning("API rate limiter unavailable", { error: error.message }).pipe(
            Effect.as(true),
          ),
        ),
      );

    const fetch = Layer.mergeAll(
      // "/rpc/", with the slash: the client joins its base URL with an empty path (src/lib/rpc.ts).
      RpcServer.layerHttp({ group: Rpcs, path: "/rpc/", protocol: "http" }).pipe(
        Layer.provide(layerHandlers),
        Layer.provide(AuthHttp.layerAuthorization),
        Layer.provide(RpcSerialization.layerJson),
      ),
      AuthHttp.layerRoutes(allowLogin),
      PingHttp.layerRoutes(allowPing).pipe(
        Layer.provide(Heartbeats.layer),
        Layer.provide(Layer.mergeAll(Recorder.layer, Maintenance.layer)),
      ),
      StatusHttp.layerRoutes(background).pipe(
        Layer.provide(StatusPages.layer),
        Layer.provide(Layer.mergeAll(Rollups.layer, Incidents.layer, Maintenance.layer)),
      ),
      ReadonlyHttp.layerRoutes(allowApiRequest).pipe(
        Layer.provide(ReadApi.layer),
        Layer.provide(
          Layer.mergeAll(Monitors.layer.pipe(Layer.provide(Rollups.layer)), Incidents.layer),
        ),
      ),
    ).pipe(
      Layer.provide(layerSession),
      // Shared by the RPC handlers, the Authorization middleware and the sign-in routes.
      Layer.provide(
        Layer.mergeAll(
          CloudflareAccess.layer.pipe(Layer.provide(FetchHttpClient.layer)),
          ApiTokens.layer,
        ),
      ),
      Layer.provide(layerDb),
      HttpRouter.toHttpEffect,
    );

    return { fetch };
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        Cloudflare.D1.QueryDatabaseBinding,
        Cloudflare.Workers.CronEventSourceLive,
        Cloudflare.Workers.RateLimitBinding,
      ),
    ),
  ),
) {}

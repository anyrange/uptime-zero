# Architecture

## Deployment

`alchemy.run.ts` declares the `UptimeZero` stack:

- **`Api`** (`src/api/Api.ts`), an Effect Worker with no public URL. It serves Effect RPC at
  `/rpc/` and the sign-in routes at `/auth/login` and `/auth/logout`, and runs two crons: checks
  every minute and retention daily at 03:17 UTC.
- **`Web`**, a `Cloudflare.Website.Vite` Worker. It serves the built SPA as static assets (free,
  and no Worker invocation) and runs `src/proxy.ts` only for `/rpc/` and `/auth/*`, which it
  forwards to `Api` through a service binding. Everything is same-origin, so the session cookie
  needs no CORS.
- **`Database`**, a D1 database. Its migrations are generated from
  `src/api/persistence/schema.ts` into `migrations/` and applied on deploy.

`ADMIN_PASSWORD` is read with `Config.Redacted` and bound as a secret. The cookie signing key is
an Alchemy-generated random value kept in stack state, so it survives deploys; destroying the
stack signs every browser out.

## Code layout

| Path                          | What lives there                                                       |
| ----------------------------- | ---------------------------------------------------------------------- |
| `src/contracts/`              | Schemas, tagged errors and the RPC group. Shared by server and client. |
| `src/api/Api.ts`              | The composition root: bindings, crons and the HTTP app.                |
| `src/api/<feature>/`          | One `Context.Service` per feature, with its `layer`.                   |
| `src/api/rpc.ts`              | RPC handlers: each procedure calls a service.                          |
| `src/api/persistence/`        | Drizzle schema, the `Db` service and `batch`.                          |
| `src/routes/`                 | TanStack Router file routes. `_app` is everything behind sign-in.      |
| `src/components/`, `src/lib/` | UI and client helpers. `src/lib/rpc.ts` holds the RPC atoms.           |

## Checks

Every minute the cron picks up to 40 unpaused monitors whose `nextCheckAt` has passed, oldest
first, and probes 10 at a time. Alert deliveries take up to 8 more requests in the same run, so
the two caps keep it under the free plan's 50 subrequests per invocation; monitors left over run
in the next minute.

Each result is written in one D1 batch: the check row, the monitor's new status and next due
time, and the incident change from `transition` (`src/api/checks/transition.ts`). The monitor
update is guarded on the status it was read with, and a partial unique index allows only one open
incident per monitor, so overlapping runs cannot double-open incidents.

When a result opens or resolves an incident, the same batch queues one `deliveries` row per
channel assigned to that monitor, so an alert is never lost or sent for a change that did not
commit.

A check is up when the final response, after redirects, is 2xx or 3xx within the
timeout.

## Notifications

A channel is one provider's target (`src/api/notifications/`), assigned to any number of
monitors:

- chat: a Slack incoming webhook, a Microsoft Teams Workflows webhook (an Adaptive Card; the
  retired Office 365 connectors are not supported), a Google Chat space webhook, a Discord
  webhook, or a Telegram bot and chat;
- push: an ntfy topic (ntfy.sh or self-hosted, optional access token), a Pushover app and user,
  or a Gotify server and app;
- email through Resend's API;
- a generic webhook with custom headers.

The channel's settings are one JSON column checked by the `ChannelConfig` union, so a provider
needs no migration. Each provider is one module on each side: its config schema in
`src/contracts/channels/`, its `buildRequest` in `src/api/notifications/providers/`, and its form
fields in `src/components/channel-form/`. The server picks the module with the tagged union's own
`ChannelConfig.match`, and the form with a registry keyed by the provider, so a provider missing a
module does not compile. `buildRequest` turns a channel and an alert into an Effect
`HttpClientRequest`, one JSON POST with the colour, icon or priority of the status, using the
alert's words from `message.ts`; it is pure and tested next to each provider.

`Notifications.send` runs the request through Effect's `HttpClient` with a 10-second timeout. A
2xx is delivered. A 4xx other than 408 and 429 is `DeliveryRejected` (a revoked webhook, a wrong
token): the provider will refuse it again. Anything else, a 5xx, 408, 429, a network failure or the
timeout, is `DeliveryUnavailable` (`delivery.ts`). After the checks, the same cron sends up to 8 due
deliveries, oldest first, one request each. A sent one is deleted; a rejected one is dropped at
once with a log line; an unavailable one is retried after 30 seconds, doubling up to an hour, and
dropped with a log line after 8 attempts. Errors name the provider's answer, never the target URL
or headers, since webhook URLs and headers carry credentials. "Send test" calls the same sender
directly and shows either failure's reason as `DeliveryFailed`.

## Auth

There is one admin. `/auth/login` compares the password against `ADMIN_PASSWORD` in constant
time, rate-limited per client address, and sets an HttpOnly, SameSite=Strict cookie holding an
expiry signed with HMAC-SHA-256. Nothing is stored. The `Authorization` RPC middleware verifies
the cookie on every admin procedure; `getStatusPage` is public.

## Retention

Daily, checks and resolved incidents older than the retention set on the Settings page are
deleted (defaults: 30 and 365 days, stored in the single-row `settings` table). The status page
shows 30 days, so a shorter check retention leaves its older bars empty.

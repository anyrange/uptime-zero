# Architecture

## Deployment

`alchemy.run.ts` declares the `UptimeZero` stack:

- **`App`** (`src/api/App.ts`), the one Worker, named by `WORKER_NAME`. Cloudflare serves the SPA,
  built by Vite (the `Client` build), from its static assets without running it (free, and no
  Worker invocation). The Worker runs only for Effect RPC at `/rpc/`, the sign-in routes at `/auth/login`, `/auth/logout` and `/auth/access`, heartbeat pings
  at `/ping/*`, status pages' public files at `/api/status/*` ([below](#status-page-files)), and
  the token API at `/api/v1/*` and MCP endpoint at `/mcp` ([below](#api-tokens-and-mcp)), and runs
  two crons: checks (with maintenance windows) every minute, and daily rollups, retention and the
  [expiry check](#domain-and-certificate-expiry) at 00:10 UTC. Everything is same-origin, so the
  session cookie needs no CORS. Under `alchemy dev` the Vite dev server runs too, and forwards
  those paths to the local Worker. Request bodies are capped (`src/api/bodyLimit.ts`): 64 KB for
  sign-in and `/mcp`, 16 MB for the rest, and a longer one is answered 413.
- **`Database`**, a D1 database. Its migrations are generated from
  `src/api/persistence/schema.ts` into `migrations/` and applied on deploy.

`ADMIN_PASSWORD` is read with `Config.Redacted` and bound as a secret. The cookie signing key is
derived from it and an Alchemy-generated random value kept in stack state, so it survives deploys;
changing the password or destroying the stack signs every browser out.

## Code layout

| Path                          | What lives there                                                       |
| ----------------------------- | ---------------------------------------------------------------------- |
| `src/contracts/`              | Schemas, tagged errors and the RPC group. Shared by server and client. |
| `src/api/App.ts`              | The composition root: bindings, crons and the HTTP app.                |
| `src/api/<feature>/`          | One `Context.Service` per feature, with its `layer`.                   |
| `src/api/rpc.ts`              | RPC handlers: each procedure calls a service.                          |
| `src/api/persistence/`        | Drizzle schema, the `Db` service and `batch`.                          |
| `src/routes/`                 | TanStack Router file routes. `_app` is everything behind sign-in.      |
| `src/components/`, `src/lib/` | UI and client helpers. `src/lib/rpc.ts` holds the RPC atoms.           |

## Checks

A monitor is one of three types, tagged by `config.type` in the contracts (`MonitorConfig`):
**HTTP**, which the app requests on a schedule, **TCP**, which it connects to on a schedule, and
**heartbeat**, which a job pings. All share the monitor row, the status, outages, alerts, checks
and uptime; a new type is one more member of the union
and its own columns. The row holds every type's columns, and a monitor writes neutral values into
the others (`src/api/monitors/rows.ts`), because relaxing a `NOT NULL` would make the migration
rebuild `monitors`, and on D1, which always enforces foreign keys, dropping the old table cascades
to every check and outage.

Every minute the cron takes the unpaused HTTP and TCP monitors whose `nextCheckAt` has passed, oldest first,
while their probe requests fit 32 (`takeWithinBudget`, `src/api/checks/budget.ts`). A monitor
reserves its worst case, one request per attempt: a monitor with 3 retries costs 4. The run stops
at the first monitor that does not fit rather than skipping ahead, so a costly monitor is not kept
waiting by cheaper ones behind it. Alert deliveries take up to 8 more requests in the same run, and
a probe follows redirects, each one a subrequest of its own, so the two caps leave 10 for redirects
under the free plan's 50 subrequests per invocation; monitors left over run in the next minute. A
monitor is best pointed at the final URL rather than one that redirects.

The Worker runs with the `global_fetch_strictly_public` compatibility flag, so a probe reaches a
host in the install's own Cloudflare zone, or another Worker of the account, as a visitor does.
Without it such a request skips the Workers, Access and WAF rules in front of the host.

D1's free plan also allows 50 queries per invocation, a batch counting as one. A run
(`src/api/minute.ts`) makes at most 47, tested in `minute.test.ts`; anything added to it must fit.

The run claims the monitors it took before probing them, moving their `nextCheckAt` one interval
ahead with a single guarded update, then probes 6 at a time (a Worker has at
most six connections waiting for an answer, and a queued one would count the wait as latency). A run with retries can last longer
than a minute, and the claim keeps the next run from probing the same monitors again.

The `Recorder` (`src/api/checks/Recorder.ts`) writes each result in one D1 batch: the check row,
the monitor's new status and next due time, and the outage change from `transition`
(`src/api/checks/transition.ts`). Every write in the batch is guarded on the status the monitor
was read with (the inserts select from the monitor row, and the monitor update comes last), so
when overlapping runs, a ping or a missed ping record the same monitor at once, only the first
lands: one check, one outage, one set of alerts. A partial unique index also allows only one open
outage per monitor.

Editing or resuming an HTTP or TCP monitor makes it due on the next run, unless a run is probing it
right now (its claim is ahead of its last check by more than an interval): the claim stays, so no
second run probes it alongside.

When a result opens or resolves an outage, the same batch queues one `deliveries` row per
channel assigned to that monitor (an insert that reads the channels itself), so an alert is never
lost or sent for a change that did not commit.

### What a check is

A monitor sends one request (any common method, its own headers, a body for methods that have one)
and judges the final response, after redirects, against its "Up when" rules
(`src/api/checks/assertions.ts`, pure and tested). Every rule must pass:

- status code between two bounds (equal bounds mean "equals"); without a status rule, 2xx and 3xx
  pass;
- body contains, or does not contain, a keyword;
- the JSON value at a dotted path (`data.status`, `items.0.id`) equals a value: a string compares
  as is, anything else as its JSON text;
- response time, to the response headers, below a limit.

The body is read only when a body or JSON rule needs it, and only its first 1 MB: the rest is never
downloaded. Scanning and parsing the body is the costly part of a check under the free plan's 10 ms
of CPU per invocation, so body rules on large responses are the first thing to trim if runs hit the
limit. The timeout covers the body read too.

Request headers, and a URL's query, may hold credentials. They are stored on the monitor, sent
with the request and nowhere else: alerts and the read-only API carry the URL without its
credentials and query (`publicTarget`), and failure reasons come from the rules or name the kind of failure
("Could not connect to the server"), never the URL, since the read-only API returns them, and
Effect's client tracing records no header values. The monitor export includes them.

A passing check slower than the monitor's "degraded above" threshold is **degraded**. Degraded
counts as up: it is part of uptime, opens no outage and sends no alert, and a degraded check
after `down` resolves the outage. It shows in amber on the monitor's status, its check bars and
latency chart, and the status page's banner and day bars.

### TCP

A TCP monitor opens a connection to its host and port with `connect()` from `cloudflare:sockets`
(`src/api/sockets/Sockets.ts`), and closes it as soon as it is open; nothing is sent. It is up when
the connection opens within the timeout, its latency is the time that took, and the "degraded
above" threshold and retries apply as for HTTP. It has no rules. A connection is one subrequest,
so it costs the probe budget the same as a request.

Workers cannot open connections to port 25, so the form and the schema refuse it, and connecting
to an address proxied by Cloudflare usually fails, which the check reports as such. The module only
exists in the Workers runtime, while Alchemy imports `App.ts` in Node at deploy time, so the
sockets layer imports it when it is built, per event.

### Retries

A failing attempt is tried again up to the monitor's retries (0 to 3), 20 seconds apart, in the
same cron run; only the last attempt is recorded. Waiting costs no CPU, and a cron invocation may
run for 15 minutes of wall-clock time, so the worst case (4 attempts at the 30-second timeout plus
3 waits, about 3 minutes) fits. Each attempt is a subrequest, which is why a monitor reserves
every retry from the run's 32 (see above), and why the run claims its monitors first.

### Heartbeats

A heartbeat monitor sends no request. Its job calls `GET`, `POST` or `HEAD` `/ping/<token>`, or
`/ping/<token>/fail` after a failed run; the token is 128 random bits, the only credential, and
"Rotate" (`rotatePingToken`) replaces it. The route (`src/api/heartbeats/http.ts`) rejects a
malformed path before any read (`parsePingPath`), then counts the ping against a per-token
rate limit (10 a minute), then looks the token up through a unique index. A ping records a check
through the `Recorder` like a probe does: an up check, or a down one for `/fail`, with
`lastPingAt`. A paused heartbeat answers `200` and records nothing.

`nextCheckAt` is a heartbeat's deadline: a ping sets it to the ping time plus the interval and the
grace period (`pingDueAt` in `src/api/heartbeats/heartbeat.ts`), as do creating, editing and
resuming it. After the HTTP checks, the minute cron takes up to 50 heartbeats whose deadline has
passed (`isLate`) and records, in one batch, a down check for each ("No ping within N min"), which opens the
outage and queues alerts as a failed probe would; while the job stays silent it records another
every interval, so uptime counts the silent time as down. The next ping resolves the outage. A miss
is recorded only while the deadline is the one it was read with, so a ping landing meanwhile wins;
a ping that finds the monitor changed since it was read is read and recorded again.
Heartbeats take nothing from the 32 probe requests. Writes cost the same as an HTTP monitor at the
same interval: a check row and a monitor update per ping, so a job pinging every minute writes
2,880 rows a day, and the rate limit caps a leaked token at about 29,000.

### Maintenance

A maintenance window (`src/api/maintenance/`) is one-off, between two times, or weekly on chosen
days at a UTC time for up to a day; weekly windows are UTC so the cron needs no time zone data.
Whether one is on is a pure rule (`schedule.ts`): a weekly occurrence covering a time started today
or yesterday. The window's `endsAt` column holds a one-off window's end and is null for a weekly
one, so "windows that have not ended" is one indexed query. The minute cron runs it once, before
the checks, and passes the set of monitors in an active window to the scheduler and to late
heartbeats; a heartbeat ping asks the same query for itself.

During a window checks still run and are recorded, flagged `maintenance`. `transition` then opens
no outage, so no alert is queued, and the monitor shows `maintenance` (blue). An outage open from
before the window stays open, and `down`, until a check passes, which resolves it and sends the
recovery alert as usual. After the window the first failure opens an outage. A check made during
maintenance is counted apart: `check_days.maintenance` and the monitor's `dayMaintenance`, never
`total`, so uptime leaves it out without any reader changing. Day bars show its share as a blue
band, and a day checked only during maintenance is blue.

## Incidents

Outages are opened and resolved by checks. Incidents (`src/api/incidents/`) are what the admin
tells status page visitors: a title, an impact (minor, major, critical), the affected monitors, an
optional postmortem link, and a timeline of updates, each with a state (investigating, identified,
monitoring, resolved) and a message. The latest update sets the incident's state; a resolved update
resolves it, and a later one reopens it (`incident.ts`). An incident shows on every enabled status
page listing one of its monitors: open ones with their timeline, resolved ones from the last 30
days in "Past incidents" (at most 10). "Declare incident" on a down monitor starts one about it.
Posting an update sends no alert, but it shows in the page's feed; incidents are kept until
deleted.

## Status page files

Besides the page itself, each enabled status page has three public files, listed with copy
buttons in its editor's "Share" section (`src/api/status/http.ts`; the paths are in
`src/contracts/status.ts`). A disabled or unknown page answers 404.

- `/api/status/<slug>/feed.xml`: RSS 2.0, one item per incident update (so a reader shows each
  update as it is posted) and one per maintenance occurrence going on or coming up, dated by its
  start; every item links to the page. The public page's "Get updates" offers it and the page
  head advertises it for feed discovery. There are no email or webhook subscribers.
- `/api/status/<slug>/badge.svg`: a shields-style badge, "status" and the page's overall status
  (`pageStatus`: the worst state among its unpaused monitors, the same rule as the page banner).
  The editor gives it as Markdown and as an HTML embed (the badge linking to the page), so no
  iframe or embed page is needed.
- `/api/status/<slug>/summary.json`: a summary for scripts, a stable shape that only gains fields
  (`StatusSummary` in `src/api/status/summary.ts`); times are ISO 8601:

  ```json
  {
    "page": { "name": "Acme", "url": "https://status.example.com/status/acme" },
    "status": "partial_outage",
    "monitors": [{ "id": "…", "name": "API", "status": "down" }],
    "activeIncidents": [
      {
        "id": "…",
        "title": "API errors",
        "impact": "major",
        "state": "identified",
        "startedAt": "2026-12-09T10:00:00.000Z",
        "monitors": ["API"],
        "latestUpdate": {
          "state": "identified",
          "message": "Rolling back.",
          "createdAt": "2026-12-09T10:05:00.000Z"
        }
      }
    ],
    "maintenance": [
      {
        "id": "…",
        "title": "Database upgrade",
        "description": "",
        "active": false,
        "startsAt": "2026-12-09T12:00:00.000Z",
        "endsAt": "2026-12-09T13:00:00.000Z",
        "monitors": ["API"]
      }
    ],
    "generatedAt": "2026-12-09T11:00:00.000Z"
  }
  ```

  `status` is `up`, `degraded`, `partial_outage`, `major_outage` (every unpaused monitor down),
  `maintenance` or `none` (no monitors); a monitor's is `pending`, `up`, `degraded`, `down`,
  `maintenance` or `paused`.

Feed readers and README badges poll, so every answer, 404s included, carries
`Cache-Control: public, max-age=60` (and `Access-Control-Allow-Origin: *`), and the Worker
keeps it in Cloudflare's cache with the Cache API: a file costs one render and its D1 reads per
minute per data centre however many fetch it, whatever query string they add. The Cache API does nothing on workers.dev, so there
only browsers and feed readers cache; a custom domain (`DOMAIN`) gets the shared cache. A file
reads the page's snapshot without history (below). Admin-written text is escaped for XML, and for
the feed's HTML descriptions escaped twice.

## Domain and certificate expiry

An HTTP or TCP monitor with "Watch expiry" on has its domain's registration, and for an https URL
its TLS certificate, read once a day by the daily cron (`src/api/expiry/`). What is read is keyed
by the domain or the certificate's `host:port` in `expiry_checks`, so monitors on the same domain
share one lookup; a row no unpaused monitor watches is deleted. A run reads the targets checked
longest ago first, at most 30 (`MAX_EXPIRY_CHECKS_PER_RUN`), skipping any read in the last 20
hours; with more than 30 the rest wait a day. A new target is read at the next 00:10 UTC.

- **Domain:** the registered domain is the host's last two labels, or three under a short list of
  suffixes registered below the second level (`co.uk`, `com.au`…; `domain.ts`). There is no Public
  Suffix List: a host under a suffix missing from the list is looked up one label short, which the
  registry answers as unknown, so it shows as couldn't read rather than as a wrong date. IANA's
  RDAP bootstrap file (`https://data.iana.org/rdap/dns.json`, one subrequest, kept in isolate
  memory for a day) names the TLD's RDAP server, and the domain's `expiration` event and registrar
  come from its answer (`rdap.ts`). Some ccTLDs (`.io`, `.de`, `.co`…) run no RDAP server.
- **Certificate:** `fetch` does not expose the peer certificate, and Certificate Transparency
  search (crt.sh) is slow and often times out, and shows what was issued rather than what is
  served. So the check opens a socket to the host, sends a TLS 1.2 ClientHello (with the host as
  SNI), and reads the server's first flight, where TLS 1.2 sends the Certificate message
  unencrypted; it parses the leaf's `notAfter` and issuer from the DER, then hangs up without
  finishing the handshake (`tls.ts`). This works for servers that still accept TLS 1.2, nearly
  all. A TLS 1.3-only server answers with an alert, and a host proxied by Cloudflare cannot be
  reached from a Worker: both show as couldn't read, with the reason.

Each lookup has 10 seconds. A failed one stores its reason and keeps the last date; the monitor
page then shows "couldn't read" and the reason, never the old date, and no alert is sent.

Alerts go out at 30, 14 and 3 days before a domain expires and 14, 7 and 3 before a certificate does
(automatic renewal replaces a 90-day certificate about 30 days before, so an earlier alert would go
out for healthy ones), one per threshold per expiry date (`EXPIRY_ALERT_DAYS`, `rule.ts`):
the row keeps the smallest threshold already alerted, a reading past several thresholds sends one,
and a new date (a renewal) starts them over. An alert is an `expiring` row in `deliveries`, written
in the batch that stores the reading, one per channel of the monitors watching the target, and the
minute cron sends it like a status alert.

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
module does not compile. `buildRequest` turns a channel and an alert (down, up, expiring, or a test) into an Effect
`HttpClientRequest`, one JSON POST with the colour, icon or priority of the status, using the
alert's words from `message.ts`; it is pure and tested next to each provider.

`Notifications.send` runs the request through Effect's `HttpClient` with a 10-second timeout. A
2xx is delivered. A 4xx other than 408 and 429 is `DeliveryRejected` (a revoked webhook, a wrong
token): the provider will refuse it again. Anything else, a 5xx, 408, 429, a network failure or the
timeout, is `DeliveryUnavailable` (`delivery.ts`). After the checks, the same cron sends up to 8 due
deliveries, oldest first, one request each. It claims them first, moving their `nextAttemptAt` two
minutes ahead with a guarded update as the scheduler claims monitors, so an overlapping run cannot
send one twice. A sent one is deleted; a rejected one is dropped at
once with a log line; an unavailable one is retried after 30 seconds, doubling up to an hour, and
dropped with a log line after 8 attempts. Errors name the provider's answer, never the target URL
or headers, since webhook URLs and headers carry credentials. An alert whose answer was lost, or
whose run died, is sent again, so every attempt carries the same `Idempotency-Key` header
(`<channel id>/<delivery id>`): Resend drops the repeat, and a webhook's receiver can. "Send test" calls the same sender
directly and shows either failure's reason as `DeliveryFailed`.

## Auth

There is one admin. `/auth/login` compares the password against `ADMIN_PASSWORD` in constant
time, rate-limited per client address, and sets an HttpOnly, SameSite=Strict cookie holding an
expiry signed with HMAC-SHA-256, `Secure` over https. Nothing is stored. The signing key is derived
from the random secret and the password, so changing `ADMIN_PASSWORD` signs every browser out. The `Authorization` RPC middleware verifies
the cookie on every admin procedure; `getStatusPage` and `signInOptions` are public.

### Cloudflare Access

Optionally, a [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/)
application can sign the admin in instead of the password (`src/api/auth/CloudflareAccess.ts`).
It is off until Settings names the team domain (`<team>.cloudflareaccess.com`) and the
application's audience (AUD) tag, kept in the one-row `cloudflare_access` table. Neither is a
secret, so they are settings rather than deploy-time secrets.

Access puts a JWT on each request it lets through, in the `Cf-Access-Jwt-Assertion` header and the
`CF_Authorization` cookie. `src/api/auth/jwt.ts` verifies it with WebCrypto, no library: RS256
only (the algorithm is never read from the token), against the team's keys from
`https://<team>/cdn-cgi/access/certs`, then `aud` must contain the AUD tag, `iss` must be
`https://<team>`, and `exp`/`nbf` must hold, with a minute of clock leeway. The keys are kept in
isolate memory and the Cache API for an hour; a token signed by an unknown key refetches them, at
most once a minute per isolate, so verifying costs no subrequest on most requests.

A valid token counts as the admin in two places:

- `GET /auth/access` trades it for the usual session cookie and redirects to `/`. The sign-in page
  links there (as "Sign in with Cloudflare Access") once Access is set up.
- The `Authorization` middleware accepts it when there is no session cookie, so when Access guards
  the whole site the app opens without the sign-in page. Because the Access cookie may be sent
  cross-site, the middleware takes it only from same-origin requests (`Sec-Fetch-Site`, or
  without it an `Origin` naming the app's host).

The password path never reads the Access settings, and any failure (no settings, a wrong AUD, the
key endpoint down) is only "not signed in by Access": a misconfiguration cannot lock the admin
out. Changing the settings needs a signed-in admin, as every setting does.

Setting it up:

1. In Cloudflare Zero Trust, note the team domain (Settings → Team name and domain). Add an Access application of type _Self-hosted_ for the site's hostname (a custom
   `DOMAIN`, or the workers.dev hostname) with the path `auth/access`, and a policy allowing the
   admin (for example, their email).
2. Copy the application's _Application Audience (AUD) Tag_ from its Basic information.
3. In Settings → Cloudflare Access, switch it on, enter both values, and save.

Protecting only `/auth/access` leaves status pages, their files, `/ping/*`, `/api/v1/*` and
`/mcp` public as they must be. To put Access in front of the whole dashboard instead, protect the
hostname and add a _Bypass_ policy (or a separate application with one) for `/status/*`,
`/assets/*`, `/logo.svg`, `/ping/*`, `/api/*` and `/mcp`.

## API tokens and MCP

Tools read the installation with read-only API tokens, created and revoked in Settings
(`src/api/tokens/`). A token is `uz_` and 32 random bytes; it is shown once, and only its SHA-256
is stored (`api_tokens`), with a short prefix to tell tokens apart and when it was last used,
updated at most every five minutes so a busy token rarely writes. Tokens are sent as
`Authorization: Bearer <token>` and grant reads only: the JSON API answers `GET` alone and every
MCP tool is a read; nothing that changes data accepts a token. Both are rate-limited to 60
requests a minute per client address (`API_RATE_LIMIT`) before the token is looked up.

What a token can read leaves out what only the admin should see: request headers and bodies,
heartbeat ping tokens, and the query string and credentials of a monitored URL
(`src/api/readonly/views.ts`). Shapes only gain fields; times are ISO 8601 and uptime is a share
from 0 to 1.

| Request                     | Answer                                                                       |
| --------------------------- | ---------------------------------------------------------------------------- |
| `GET /api/v1/status`        | Overall `status`, monitors counted by state, open incidents.                 |
| `GET /api/v1/monitors`      | `{ monitors }`: each monitor's type, target, status, last check, `uptime7d`. |
| `GET /api/v1/monitors/<id>` | `{ monitor, uptime: { today, days7, days30 }, recentChecks, outages }`.      |
| `GET /api/v1/outages`       | `{ outages }`: the latest 100, newest first.                                 |
| `GET /api/v1/incidents`     | `{ incidents }`: the latest, newest first, with affected monitor ids.        |

Errors are `{ "error": "…" }` with 401 (no or unknown token), 404, 405 or 429 (with `Retry-After`).

`POST /mcp` is a stateless [MCP](https://modelcontextprotocol.io) server over Streamable HTTP
(`src/api/readonly/mcp.ts`): one JSON-RPC request per POST, answered with one JSON object; no
sessions, SSE or GET stream (GET and DELETE get 405). It speaks the stateless revision 2026-07-28
(`server/discover`, the version in each request's `_meta`, mirrored with the method and tool name
in the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers, which must match the body) and,
for older clients, the handshake revisions 2025-11-25, 2025-06-18 and 2025-03-26 (`initialize`,
`notifications/initialized`, `ping`), without minting a session. Its read-only tools,
`get_status`, `list_monitors`, `get_monitor`, `list_outages` and `list_incidents`, answer the same
views as the JSON API, as structured content and as JSON text. Settings shows the endpoint and a
client configuration to copy:

```json
{
  "mcpServers": {
    "uptime-zero": {
      "type": "http",
      "url": "https://status.example.com/mcp",
      "headers": { "Authorization": "Bearer uz_…" }
    }
  }
}
```

## Daily rollups

Uptime never counts raw checks. At a 1 minute interval a monitor writes 1,440 checks a day, and
D1's free plan reads 5 million rows a day: counting them for a 30 day status page would read 43,200
rows per monitor per view, and the overview's former rolling 24 hours read 2,880 per monitor on
every refresh (with 10 monitors, the day's reads in about 3 hours of an open dashboard).

Instead, uptime is over UTC calendar days, from two sources:

- **Days that ended:** `check_days`, one row per monitor per day (checks, passing checks with
  degraded included, degraded checks, and apart from those, checks made during maintenance),
  written by the daily cron at 00:10 UTC.
- **Today:** counts on the monitor row (`countedDay`, `dayTotal`, `dayUp`, `dayDegraded`,
  `dayMaintenance`), updated
  by the monitor update already in each check's batch, so they cost no extra row written. A check
  on a new day starts them over. They are counted in SQL rather than from the row read before
  probing, because an earlier run still retrying the monitor may write in between.

`Rollups.days` reads rolled-up days up to the latest one in the table, raw checks only for days
after it that ended (`rawFrom` in `src/api/checks/rollup.ts`: none, except in the ten minutes before
the cron, or after a missed run), and today from the monitor rows its caller already read.

The cron writes one row per monitor per day, with one `INSERT … SELECT` over the day's checks
(1,440 rows read per 1 minute monitor, once). An upsert per check would instead add 1,440 writes a
day per monitor to the 2,880 its checks already cost (check row and monitor update), against a
free 100,000. It rolls up, in one contiguous run, the days from the oldest check after the latest
rollup to yesterday, at most 31 days per run, oldest first; the first runs after an upgrade
backfill the history still in `checks` this way, within the 90 days rollups are kept. Rows are
upserted, so a rerun writes the same totals. A check written after its day was rolled up is not
counted; the cron runs ten minutes after midnight so the day's last run, retries included, has
finished.

### Rows read per refresh

Screens refresh every 60 seconds while visible. With `M` monitors:

| Screen            | Reads                                                                                 | 10 monitors |
| ----------------- | ------------------------------------------------------------------------------------- | ----------- |
| Overview          | `M` monitors, 1 latest rollup day, `6M` rollups (7 day uptime), `30M` latest checks   | ~370        |
| Outages           | up to 100 outages and their monitors                                                  | ≤200        |
| Monitor detail    | the monitor, 1, 29 rollups, the latest 100 checks, up to 20 outages                   | ~150        |
| Status page       | the page, `M` links and monitors, 1, `29M` rollups, incidents and maintenance (below) | ~320        |
| Feed, badge, JSON | the page, `M` links and monitors, incidents and maintenance (cached, below)           | ~40         |
| Incidents         | the latest 100 incidents and their monitor links                                      | ≤300        |
| Incident          | the incident, its monitor links and updates                                           | ~20         |
| Maintenance       | every window and its monitor links                                                    | ~50         |

The latest checks come through the `(monitorId, checkedAt)` index with a `LIMIT`, one short index
read per monitor (the overview's sparkline is a correlated `IN (… LIMIT 30)` per monitor), and a
monitor's outages through `(monitorId, startedAt)`. An overview left open all day with 10
monitors, outages included, reads about 820,000 rows; a status page of 10 monitors about
460,000 per visitor-day.

A status page and its files also read, whatever its size, the incidents open or resolved in the
last 30 days (through the `resolvedAt` index) with their monitor links and updates, and the
maintenance windows that have not ended (through the `endsAt` index) with their links: a few
dozen rows, since both are written by hand. Older incidents and past one-off windows are never
read. The minute cron reads the same windows once per run (1,440 small reads a day).

## Retention

Daily, after the rollup, checks and resolved outages older than the retention set on the
Settings page are deleted (defaults: 7 and 365 days, stored in the single-row `settings` table).
Checks are deleted only once they are rolled up, so a shorter retention never loses a day of
history. Raw checks feed the checks list, the latency chart and the sparklines; daily totals are kept for
90 days whatever the check retention.

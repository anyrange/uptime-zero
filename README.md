# Uptime Zero

A sleek self-hosted uptime monitor for your free Cloudflare plan.

Uptime Zero runs entirely on Cloudflare Workers, D1, and cron triggers — no VPS, Docker host, or external database to maintain. Manage HTTP, TCP and heartbeat monitors, outages, incidents, maintenance windows, alerts, and public status pages from a built-in web dashboard instead of editing config files and redeploying.

[Demo](https://uptime.anyranges.workers.dev) (password `admin`) · [Self-hosting](#self-hosting) · [Docs](docs/)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/overview-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/overview-light.png">
  <img alt="Uptime Zero overview dashboard with demo monitors" src="docs/assets/overview-light.png">
</picture>

## Features

- **Runs on Cloudflare's free plan:** deploys to your own account as one Worker, one D1
  database, and two cron triggers, with the UI served as free static assets.
- **HTTP monitors:** check endpoints with any common method, custom headers and a request body,
  every 1 to 1440 minutes, with a configurable timeout.
- **TCP monitors:** check that a host's port accepts connections (a database, SSH, a mail
  submission port), timing how long the connection takes to open.
- **Domain and certificate expiry:** once a day, read when an HTTP or TCP monitor's domain
  registration expires (over RDAP) and, for https, when its TLS certificate does, and alert 30, 14
  and 3 days before for a domain, 14, 7 and 3 for a certificate.
- **Heartbeat monitors:** a cron job, backup script or CI workflow calls its monitor's secret ping
  URL (or `/fail` on error); the monitor goes down when no ping arrives within the expected
  interval plus a grace period. Snippets for cron, curl and GitHub Actions are on the monitor page.
- **Assertions:** decide what "up" means with rules on the status code, body keywords, a JSON value
  and response time; mark slow but passing checks as degraded.
- **Automatic outages:** retry a failing check up to 3 times, open an outage when it still fails
  and resolve it on recovery.
- **Incidents:** tell status page visitors what's going on with a title, impact, affected monitors
  and a timeline of updates (investigating, identified, monitoring, resolved), plus an optional
  postmortem link; declare one straight from a down monitor.
- **Maintenance windows:** schedule one-off or weekly (UTC) maintenance for chosen monitors; checks
  keep running but failures open no outage, send no alert and don't count against uptime, and
  status pages show the window in blue.
- **Uptime and latency:** inspect today's, 7-day, and 30-day uptime, latency percentiles
  (`p50`/`p90`/`p95`/`p99`), and recent checks for each monitor.
- **Public status pages:** publish one or more status pages at `/status/<slug>` with custom titles,
  logos, chosen monitors, 30-day uptime bars read from daily totals (so a page view stays cheap
  however often monitors are checked), open incidents, upcoming maintenance and past incidents.
- **Feeds, badges and JSON:** each status page has an RSS feed of incident updates and
  maintenance, a shields-style SVG status badge (with Markdown and HTML embed snippets), and a
  public JSON summary, all cached for a minute so bots and feed readers stay cheap.
- **Alerts:** notify Slack, Microsoft Teams, Google Chat, Discord, Telegram, ntfy, Pushover,
  Gotify, email (via Resend), or any webhook on down and recovery events, queued with the outage
  change and retried with backoff until delivered.
- **Export, import, and retention:** move monitors between installs as JSON, and configure check
  and outage retention in Settings (default 7 days and 1 year); daily uptime totals are kept for
  90 days.
- **Keyboard-friendly dashboard:** single-admin sign-in backed by a secret password, optionally
  through Cloudflare Access instead, dark and light themes, and a `⌘K` command menu.
- **API and MCP:** create read-only API tokens to read status, monitors, outages and incidents
  from a JSON API, or connect an AI assistant to the built-in MCP endpoint at `/mcp`.

## Self-hosting

Requires Node.js 24+, [Vite+](https://viteplus.dev), and a free Cloudflare account.

```sh
git clone https://github.com/anyrange/uptime-zero.git && cd uptime-zero
vp install
pnpm exec alchemy profile create default
pnpm exec alchemy profile edit --add Cloudflare  # sign in to your Cloudflare account
cp .env.example .env                             # set ADMIN_PASSWORD (and optional DOMAIN)
vp run deploy --stage prod
```

Alchemy provisions the Worker, the D1 database, migrations,
and cron triggers in your account and prints the site URL. Sign in at `/login` with `ADMIN_PASSWORD`.
See [docs/self-hosting.md](docs/self-hosting.md) for custom domains, updates, and teardown.

## Known limitations

| Area           | Limit                                                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Check interval | At most once per minute (1-minute cron trigger)                                                                                                       |
| Throughput     | Up to 32 probe requests (retries included) + 8 alert deliveries per minute (fits Cloudflare's 50-subrequest free-plan cap; overflow runs next minute) |
| Probe regions  | Runs from Cloudflare's network rather than user-chosen regions                                                                                        |
| Monitor types  | HTTP, TCP and heartbeat — no DNS monitors yet; TCP cannot reach port 25 or, usually, hosts proxied by Cloudflare                                      |
| Expiry         | Up to 30 domains and certificates read a day; certificates need TLS 1.2 and a host not proxied by Cloudflare; some TLDs (.io, .de…) publish no RDAP   |
| Heartbeats     | Expected every 1 to 1440 minutes; pings are rate-limited to 10 a minute per monitor                                                                   |
| Accounts       | Single admin password; no teams                                                                                                                       |

## Contributing

Small, focused fixes are the most likely to be merged. Before opening a pull request, read the
project docs:

- [CONTRIBUTING.md](CONTRIBUTING.md): development setup and releases
- [AGENTS.md](AGENTS.md): codebase conventions
- [DESIGN.md](DESIGN.md): design system
- [docs/](docs/): architecture and self-hosting docs

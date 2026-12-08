# Uptime Zero

A simple self-hostable uptime monitor for the Cloudflare free plan.

Uptime Zero runs entirely on Cloudflare Workers, D1, and cron triggers, with nothing else to keep
running. It checks your HTTP endpoints on a schedule, tracks incidents when they go down and
recover, and publishes a public status page.

> [!WARNING]
> Uptime Zero is early-stage software. Expect breaking changes while it takes shape.

[Status page demo](https://uptime.gagrstan.xyz/status) · [Self-hosting](docs/self-hosting.md) ·
[Architecture](docs/architecture.md) · [Issues](https://github.com/anyrange/uptime-zero/issues)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/overview-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/overview-light.png">
  <img alt="Uptime Zero overview dashboard with demo monitors" src="docs/assets/overview-light.png">
</picture>

## What it does

- **HTTP monitors:** check endpoints with GET or HEAD every 1 to 1440 minutes, with a configurable
  timeout.
- **Incidents:** open an incident on the first failed check and resolve it on the first success.
- **Uptime and latency:** view uptime over 24 hours, 7 days, and 30 days, latency percentiles
  (p50/p90/p95/p99), and recent checks for each monitor.
- **Public status page:** publish 30-day uptime bars at `/status` for monitors marked public.
- **Alerts:** notify Discord, Telegram, or any webhook when a monitor goes down or recovers, retried
  with backoff until delivered.
- **Export, import, and retention:** export and import monitors as JSON, and set check and incident
  retention in Settings (default 30 days and a year).
- **Single-admin UI:** sign in with a password set as a secret, and navigate with the ⌘K command
  menu.

## Known limitations

Checks run on a once-a-minute cron, so a monitor is checked at most once a minute. Each run checks
up to 40 due monitors to stay within the free plan's 50-subrequest limit per invocation, and the
rest run the next minute.

Checks come from Cloudflare's network rather than from multiple chosen regions, and only HTTP
monitors are supported (no DNS, TCP, or push/heartbeat monitors yet). There is a single admin
account, with no teams.

## Contributing

Small, focused fixes are the most likely to be merged. Before opening a pull request, read the
project docs:

- [CONTRIBUTING.md](CONTRIBUTING.md): development setup and releases
- [AGENTS.md](AGENTS.md): codebase conventions
- [DESIGN.md](DESIGN.md): design system
- [docs/](docs/): architecture and self-hosting docs

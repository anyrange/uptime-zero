# Uptime Zero

**Simple self-hostable uptime monitoring that runs on the Cloudflare free plan.**

Uptime Zero checks your HTTP endpoints on a schedule, records incidents when they go down and
come back, and publishes a public status page. It runs entirely on Cloudflare Workers, D1 and
cron triggers, with nothing else to keep running.

> [!WARNING]
> Uptime Zero is early-stage software. Expect breaking changes while it takes shape.

## Features

- HTTP monitors (GET or HEAD), checked every 1 to 1440 minutes
- Incidents opened on the first failed check and resolved on the first success
- Uptime over 24 hours, 7 days and 30 days, with the latest checks per monitor
- A public status page at `/status` for the monitors you mark public
- Alerts to Discord, Telegram or any webhook when a monitor goes down or comes back, retried
  until delivered
- Monitor export and import as JSON
- One admin account behind a password; check and incident retention are set in Settings
  (30 days and a year by default)

## Stack

[Alchemy](https://alchemy.run) deploys two Workers and a D1 database from `alchemy.run.ts`. The
server is [Effect](https://effect.website) with Effect RPC; the client is a React SPA on TanStack
Router. [Vite+](https://viteplus.dev) (`vp`) formats, lints, type checks, tests and builds.
[docs/architecture.md](docs/architecture.md) has the details.

## Local development

You need Node.js 24+, [Vite+](https://viteplus.dev) and a Cloudflare account signed in with
Alchemy (Alchemy keeps its state in your account, also during development).

```sh
vp install
pnpm exec alchemy profile create  # once, if `alchemy profile list` has no Cloudflare account
cp .env.example .env              # then set ADMIN_PASSWORD
vp run dev                        # alchemy dev: local workerd and D1, live reload
```

`vp run dev` runs the whole stack. `vp dev` runs only the Vite dev server for the SPA, without the
API, so it is of little use on its own.

Before you push:

```sh
vp check   # format, lint, type check
vp test
vp build
```

## Deploy

```sh
vp run deploy   # alchemy deploy: D1 migrations, both Workers, secrets from .env
```

The output prints the site URL. Sign in at `/login` with `ADMIN_PASSWORD`. `vp run destroy`
deletes everything the stack created.

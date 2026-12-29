# uptime-zero

## 0.3.3

### Patch Changes

- 1b11e3d: Monitors of sites in your own Cloudflare zone or account now see what visitors see, Workers and Access included. Webhook and email alerts carry an `Idempotency-Key`, so a repeated send can be dropped. Oversized requests are refused, and "too many requests" answers say when to try again.

## 0.3.2

### Patch Changes

- d8178cc: Fix lost and false alerts: recovery alerts for TCP and heartbeat monitors reach Slack, Pushover and Gotify, a ping arriving as its heartbeat is marked late is no longer lost or overruled, a mass outage no longer keeps a run from sending its alerts, and slow sites no longer inflate other monitors' latency. Certificates alert 14, 7 and 3 days before expiry, so a healthy automatic renewal stays quiet. Alerts no longer include a monitored URL's query string or credentials. The session cookie is `Secure` over https, and changing `ADMIN_PASSWORD` signs every browser out (this update does too, once). A failed refresh keeps the screen, and unsaved form edits, instead of replacing it with an error.

## 0.3.1

### Patch Changes

- dbe6037: The header breadcrumb follows the sidebar button with a chevron instead of a divider, and each section's crumb shows its icon.

## 0.3.0

### Minor Changes

- de09df2: Deploy as one Worker: it serves the app, its API and its crons, named by `WORKER_NAME` and attached to `DOMAIN`.

## 0.2.0

### Minor Changes

- d2182a9: Sign in through Cloudflare Access instead of the password, create read-only API tokens for a small JSON API (`/api/v1`), and connect AI agents to the built-in MCP endpoint (`/mcp`) with the same token.
- 13d9626: Monitors can now send any common HTTP method with custom headers and a request body, and decide what "up" means with rules on the status code, body keywords, a JSON value and response time. A failing check can retry up to 3 times before it counts, and a slow but passing check shows as degraded on the dashboard and status pages without opening an outage.
- 12c9331: Uptime is now counted from daily totals and today's running counts instead of every check, so status pages, the overview and monitor pages stay within D1's free read limit at 1-minute intervals. The overview shows 7-day uptime and a monitor shows today's (UTC), 7-day and 30-day uptime. Existing history is rolled up on the first runs. Checks are now kept for 7 days by default, and daily totals for 90 days.
- af7e92b: Heartbeat monitors watch scheduled jobs: the job calls its monitor's ping URL (`/ping/<token>`, or `/ping/<token>/fail` to report a failed run) and the monitor goes down, opening an outage and sending alerts, when no ping arrives within the expected interval plus a grace period. The monitor page shows the ping URL with copy and rotate, snippets for cron, curl and GitHub Actions, the last ping and when the next is due. Monitor exports now nest each type's settings under `config` (version 2); files from earlier versions no longer import.
- 9d7f1bf: Write incidents for your status pages: a title, impact, affected monitors and a timeline of investigating, identified, monitoring and resolved updates, or declare one straight from a down monitor. Schedule one-off or weekly maintenance windows: checks keep running, but failures open no outage, send no alert and don't count against uptime, and status pages show the window. The automatic down periods are now called outages. The sidebar's Monitors label now opens the monitors list.
- ea07a06: Alerts can now go to Slack, Microsoft Teams (Workflows), Google Chat, ntfy, Pushover, Gotify and email through Resend, besides Discord, Telegram and webhooks. A provider that rejects an alert outright (for example a revoked webhook) is no longer retried.
- 28f4473: Each status page now has an RSS feed of its incidents and maintenance, a status badge (also as an HTML embed) and a JSON summary, with copyable links in the page editor and a "Get updates" menu on the public page.
- 11e9dea: Status pages are now their own section: create several, pick their monitors, give each a name, address and logo, turn them on or off, and hide the "Powered by" footer. Pages load their data ahead of time, with skeletons shaped like the real layout.
- f7a0dcb: TCP monitors check that a host and port accept connections. HTTP and TCP monitors can watch domain expiry (RDAP) and, on https, the served certificate's expiry, with alerts 30, 14 and 3 days ahead; hosts that can't be read show why.

## 0.1.0

### Minor Changes

- First release of the rebuilt Uptime Zero: an Effect API worker and a React SPA on Cloudflare's free plan, deployed with Alchemy. HTTP checks every minute, incidents, a public status page, notifications, and monitor import and export.

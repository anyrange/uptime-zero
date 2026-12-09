---
"uptime-zero": minor
---

Heartbeat monitors watch scheduled jobs: the job calls its monitor's ping URL (`/ping/<token>`, or `/ping/<token>/fail` to report a failed run) and the monitor goes down, opening an incident and sending alerts, when no ping arrives within the expected interval plus a grace period. The monitor page shows the ping URL with copy and rotate, snippets for cron, curl and GitHub Actions, the last ping and when the next is due. Monitor exports now nest each type's settings under `config` (version 2); files from earlier versions no longer import.

---
"uptime-zero": minor
---

Monitors can now send any common HTTP method with custom headers and a request body, and decide what "up" means with rules on the status code, body keywords, a JSON value and response time. A failing check can retry up to 3 times before it counts, and a slow but passing check shows as degraded on the dashboard and status pages without opening an incident.

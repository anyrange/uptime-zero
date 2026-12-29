---
"uptime-zero": patch
---

Monitors of sites in your own Cloudflare zone or account now see what visitors see, Workers and Access included. Webhook and email alerts carry an `Idempotency-Key`, so a repeated send can be dropped. Oversized requests are refused, and "too many requests" answers say when to try again.

---
"uptime-zero": patch
---

Fix lost and false alerts: recovery alerts for TCP and heartbeat monitors reach Slack, Pushover and Gotify, a ping arriving as its heartbeat is marked late is no longer lost or overruled, a mass outage no longer keeps a run from sending its alerts, and slow sites no longer inflate other monitors' latency. Certificates alert 14, 7 and 3 days before expiry, so a healthy automatic renewal stays quiet. Alerts no longer include a monitored URL's query string or credentials. The session cookie is `Secure` over https, and changing `ADMIN_PASSWORD` signs every browser out (this update does too, once). A failed refresh keeps the screen, and unsaved form edits, instead of replacing it with an error.

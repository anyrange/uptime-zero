---
"uptime-zero": minor
---

Status pages and 7- and 30-day uptime now read daily totals that the daily cron rolls up, instead of counting every check, so they stay within D1's free read limit at 1-minute intervals. Existing history is rolled up on the first runs. Checks are now kept for 7 days by default, and daily totals for 90 days.

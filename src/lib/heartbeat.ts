// A heartbeat's ping URL and the snippets that call it from a job. The URL is on the app's own
// origin: the Web worker forwards `/ping/*` to the Api worker (alchemy.run.ts).

export const pingUrl = (origin: string, token: string) => `${origin}/ping/${token}`;

const DAY_MINUTES = 1440;

/**
 * A crontab schedule that runs every `intervalMinutes`, or `undefined` when cron has no exact one:
 * a step of minutes must divide the hour, and a step of hours the day.
 */
export function cronSchedule(intervalMinutes: number): string | undefined {
  if (intervalMinutes === 1) {
    return "* * * * *";
  }
  if (intervalMinutes < 60) {
    return 60 % intervalMinutes === 0 ? `*/${intervalMinutes} * * * *` : undefined;
  }
  if (intervalMinutes === DAY_MINUTES) {
    return "0 0 * * *";
  }
  const hours = intervalMinutes / 60;
  if (!Number.isInteger(hours) || 24 % hours !== 0) {
    return undefined;
  }
  return hours === 1 ? "0 * * * *" : `0 */${hours} * * *`;
}

export type SnippetKind = "cron" | "curl" | "github";

/** Quiet, bounded, retried: a ping must never hang or fail the job it reports on. */
const curl = (url: string) => `curl -fsS -m 10 --retry 3 -o /dev/null ${url}`;

/** Ways to ping `url` from a job; cron only when it can run every `intervalMinutes` exactly. */
export function pingSnippets(
  url: string,
  intervalMinutes: number,
): ReadonlyArray<{ readonly kind: SnippetKind; readonly code: string }> {
  const schedule = cronSchedule(intervalMinutes);
  const job = "/path/to/job.sh";
  return [
    ...(schedule === undefined
      ? []
      : [{ kind: "cron" as const, code: `${schedule} ${job} && ${curl(url)}` }]),
    { kind: "curl", code: `${job} && ${curl(url)} || ${curl(`${url}/fail`)}` },
    {
      kind: "github",
      code: [
        `- if: success()`,
        `  run: ${curl(url)}`,
        `- if: failure()`,
        `  run: ${curl(`${url}/fail`)}`,
      ].join("\n"),
    },
  ];
}

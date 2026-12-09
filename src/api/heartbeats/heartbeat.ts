// The rules of heartbeat monitors: a job calls `/ping/<token>` every interval, and the monitor is
// down once a ping is more than its grace period late. Pure, so they are tested without D1.
//
// A heartbeat's `nextCheckAt` is its deadline. A ping moves it a whole interval plus the grace
// ahead; the minute cron marks a monitor down once it passes (`isLate`), and while no ping comes,
// records another missed check every interval, so uptime counts the silent time as down.
const MINUTE = 60_000;

interface Schedule {
  readonly intervalMinutes: number;
  readonly graceMinutes: number;
}

/** The deadline for the next ping after one at `at` (or after creating or resuming the monitor). */
export const pingDueAt = (at: number, schedule: Schedule) =>
  at + (schedule.intervalMinutes + schedule.graceMinutes) * MINUTE;

/** No ping came by the deadline. */
export const isLate = (now: number, dueAt: number) => now > dueAt;

/** When a heartbeat that is still silent records its next missed check. */
export const nextMissAt = (now: number, intervalMinutes: number) => now + intervalMinutes * MINUTE;

/** Why a missed check is down, in the words of the other check errors (English, stored). */
export const missedError = (schedule: Schedule) =>
  `No ping within ${schedule.intervalMinutes + schedule.graceMinutes} min`;

export const FAILED_PING_ERROR = "The job reported a failure";

/** 16 random bytes, base64url: 22 characters, unguessable, safe in a URL path. */
export const makePingToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
};

const TOKEN = /^[A-Za-z0-9_-]{22}$/;

/**
 * A ping's token and what it reports, from the request path: `/ping/<token>` is up and
 * `/ping/<token>/fail` is down; a trailing slash is allowed. `undefined` for anything else, so a
 * malformed path costs no database read.
 */
export function parsePingPath(
  pathname: string,
): { readonly token: string; readonly outcome: "up" | "down" } | undefined {
  const [root, token, action, ...rest] = pathname.replace(/\/$/, "").split("/").slice(1);
  if (root !== "ping" || token === undefined || !TOKEN.test(token) || rest.length > 0) {
    return undefined;
  }
  if (action === undefined) {
    return { token, outcome: "up" };
  }
  return action === "fail" ? { token, outcome: "down" } : undefined;
}

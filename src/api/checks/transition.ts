import type { MonitorStatus } from "#/contracts/monitors.ts";

/**
 * A check's effect on its monitor: the new status, and whether an incident opens or resolves.
 * The first failed check after `up` or `pending` opens one; the first success after `down`
 * resolves it.
 */
export function transition(previous: MonitorStatus, ok: boolean) {
  if (ok) {
    return { status: "up", incident: previous === "down" ? "resolve" : "none" } as const;
  }
  return { status: "down", incident: previous === "down" ? "none" : "open" } as const;
}

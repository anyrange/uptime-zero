import type { MonitorStatus } from "#/contracts/monitors.ts";

export type IncidentChange = "open" | "resolve" | "none";

/**
 * A check's effect on its monitor: the new status, and whether an incident opens or resolves.
 * The first failed check after `up` or `pending` opens one; the first success after `down`
 * resolves it.
 */
export function transition(
  previous: MonitorStatus,
  ok: boolean,
): { readonly status: MonitorStatus; readonly incident: IncidentChange } {
  if (ok) {
    return { status: "up", incident: previous === "down" ? "resolve" : "none" };
  }
  return { status: "down", incident: previous === "down" ? "none" : "open" };
}

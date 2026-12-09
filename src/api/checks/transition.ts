import type { CheckOutcome, MonitorStatus } from "#/contracts/monitors.ts";

/**
 * A check's effect on its monitor: the new status, and whether an incident opens or resolves.
 * The first failed check after `up`, `degraded` or `pending` opens one; the first passing check
 * after `down` resolves it. Degraded counts as passing: it opens nothing and sends no alert, it
 * only shows.
 */
export function transition(previous: MonitorStatus, outcome: CheckOutcome) {
  if (outcome !== "down") {
    return { status: outcome, incident: previous === "down" ? "resolve" : "none" } as const;
  }
  return { status: "down", incident: previous === "down" ? "none" : "open" } as const;
}

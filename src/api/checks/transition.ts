import type { CheckOutcome, MonitorStatus } from "#/contracts/monitors.ts";

/**
 * A check's effect on its monitor: the new status, and whether an outage opens or resolves.
 * The first failed check after any other status opens one; the first passing check after `down`
 * resolves it. Degraded counts as passing: it opens nothing and sends no alert, it only shows.
 *
 * During maintenance a check opens nothing and the monitor shows `maintenance`, but an outage open
 * from before the window still resolves on a passing check, and stays `down` until one does, so
 * `down` always means an open outage. After the window, a failure opens an outage as usual.
 */
export function transition(previous: MonitorStatus, outcome: CheckOutcome, maintenance = false) {
  const outage = previous === "down" ? "resolve" : "none";
  if (outcome !== "down") {
    return { status: maintenance ? "maintenance" : outcome, outage } as const;
  }
  if (previous === "down") {
    return { status: "down", outage: "none" } as const;
  }
  return maintenance
    ? ({ status: "maintenance", outage: "none" } as const)
    : ({ status: "down", outage: "open" } as const);
}

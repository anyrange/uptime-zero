// Numbers the screens derive from what the API returns.
import type { Check, CheckOutcome, Monitor, MonitorStatus } from "#/contracts/monitors.ts";

/** A paused monitor shows as paused whatever its last status was. */
export type DisplayStatus = MonitorStatus | "paused";

export const displayStatus = (monitor: {
  readonly status: MonitorStatus;
  readonly paused: boolean;
}): DisplayStatus => (monitor.paused ? "paused" : monitor.status);

export const checkStatus = (check: Check): CheckOutcome =>
  check.ok ? (check.degraded ? "degraded" : "up") : "down";

/** How many monitors are in each state. */
export function countByStatus(monitors: ReadonlyArray<Monitor>): Record<DisplayStatus, number> {
  const counts: Record<DisplayStatus, number> = {
    up: 0,
    degraded: 0,
    down: 0,
    pending: 0,
    paused: 0,
  };
  for (const monitor of monitors) {
    counts[displayStatus(monitor)] += 1;
  }
  return counts;
}

/** The `p`th percentile (0–100) of the measured latencies, or null when nothing was measured. */
export function latencyPercentile(checks: ReadonlyArray<Check>, p: number): number | null {
  const latencies = checks
    .flatMap((check) => (check.latencyMs === null ? [] : [check.latencyMs]))
    .sort((a, b) => a - b);
  if (latencies.length === 0) {
    return null;
  }
  // Nearest rank: the smallest value with at least p% of the values at or below it.
  const rank = Math.max(1, Math.ceil((p / 100) * latencies.length));
  return latencies[rank - 1] ?? null;
}

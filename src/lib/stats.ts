// Numbers the screens derive from what the API returns.
import type { Check, CheckOutcome, Monitor, MonitorStatus } from "#/contracts/monitors.ts";
import type { StatusDay } from "#/contracts/status.ts";

/** A paused monitor shows as paused whatever its last status was. */
export type DisplayStatus = MonitorStatus | "paused";

export const displayStatus = (monitor: {
  readonly status: MonitorStatus;
  readonly paused: boolean;
}): DisplayStatus => (monitor.paused ? "paused" : monitor.status);

/** A check made during maintenance shows as maintenance, whatever it found. */
export const checkStatus = (check: Check): CheckOutcome | "maintenance" =>
  check.maintenance ? "maintenance" : check.ok ? (check.degraded ? "degraded" : "up") : "down";

/**
 * How a day's bar looks: its colour, and the shares of all its checks shown as bands at the bottom
 * (failures, then degraded, then maintenance). `uptime` leaves maintenance out; `null` when every
 * check was made during maintenance, and the bar is then all maintenance.
 */
export function dayBar(day: StatusDay) {
  const all = day.total + day.maintenance;
  const uptime = day.total === 0 ? null : day.up / day.total;
  return {
    tone: uptime === null ? "maintenance" : uptime === 0 ? "down" : "up",
    uptime,
    failures: (day.total - day.up) / all,
    degraded: day.degraded / all,
    maintenance: day.maintenance / all,
  } as const;
}

/** How many monitors are in each state. */
export function countByStatus(monitors: ReadonlyArray<Monitor>): Record<DisplayStatus, number> {
  const counts: Record<DisplayStatus, number> = {
    up: 0,
    degraded: 0,
    down: 0,
    pending: 0,
    maintenance: 0,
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

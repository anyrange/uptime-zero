// One line saying what a monitor watches, for lists and headers: an HTTP monitor's URL, or how
// often a heartbeat expects its job.
import type { Monitor } from "#/contracts/monitors.ts";
import { formatDuration } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

const MINUTE = 60_000;

export const monitorTarget = ({ config, intervalMinutes }: Monitor) =>
  config.type === "http"
    ? config.url
    : m.monitor_heartbeat_target({ interval: formatDuration(intervalMinutes * MINUTE) });

/** The detail header's line: the method and URL, or the heartbeat's schedule and grace. */
export const monitorSummary = ({ config, intervalMinutes }: Monitor) =>
  config.type === "http"
    ? `${config.method} ${config.url}`
    : m.monitor_heartbeat_summary({
        interval: formatDuration(intervalMinutes * MINUTE),
        grace: formatDuration(config.graceMinutes * MINUTE),
      });

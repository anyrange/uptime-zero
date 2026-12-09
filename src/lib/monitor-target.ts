// One line saying what a monitor watches, for lists and headers: an HTTP monitor's URL, a TCP
// monitor's host and port, or how often a heartbeat expects its job.
import type { Monitor } from "#/contracts/monitors.ts";
import { formatDuration } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

const MINUTE = 60_000;

export const monitorTarget = ({ config, intervalMinutes }: Monitor) => {
  switch (config.type) {
    case "http":
      return config.url;
    case "tcp":
      return `${config.host}:${config.port}`;
    case "heartbeat":
      return m.monitor_heartbeat_target({ interval: formatDuration(intervalMinutes * MINUTE) });
  }
};

/** The detail header's line: the method and URL, the host and port, or the heartbeat's schedule. */
export const monitorSummary = (monitor: Monitor) => {
  const { config, intervalMinutes } = monitor;
  switch (config.type) {
    case "http":
      return `${config.method} ${config.url}`;
    case "tcp":
      return m.monitor_tcp_summary({ address: monitorTarget(monitor) });
    case "heartbeat":
      return m.monitor_heartbeat_summary({
        interval: formatDuration(intervalMinutes * MINUTE),
        grace: formatDuration(config.graceMinutes * MINUTE),
      });
  }
};

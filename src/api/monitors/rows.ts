// A monitor's type-specific settings to and from its row. The row has every type's columns
// (`schema.ts`); a monitor writes its own and neutral values in the others, so a row never keeps
// stale settings of a type it no longer has.
import type { SQL } from "drizzle-orm";

import type {
  HttpConfig,
  Monitor,
  MonitorConfig,
  ProbeConfig,
  TcpConfig,
} from "#/contracts/monitors.ts";

import type { monitors } from "../persistence/schema.ts";

type MonitorRow = typeof monitors.$inferSelect;

const NO_HTTP = {
  url: "",
  method: "GET",
  timeoutMs: 0,
  headers: [],
  body: null,
  assertions: [],
  retries: 0,
  degradedAboveMs: null,
  checkExpiry: false,
} as const;

const NO_TCP = { host: "", port: 0 } as const;

const NO_HEARTBEAT = { pingToken: null, graceMinutes: 0, lastPingAt: null } as const;

/**
 * The columns `config` sets. `pingToken` is a heartbeat's token: a new one on insert, and on update
 * an expression that keeps the one it has, so editing a heartbeat does not change its URL.
 */
export const configColumns = (config: MonitorConfig, pingToken: string | SQL) => {
  switch (config.type) {
    case "http":
      return { ...config, ...NO_TCP, ...NO_HEARTBEAT };
    case "tcp":
      return { ...NO_HTTP, ...config, ...NO_HEARTBEAT };
    case "heartbeat":
      return {
        ...NO_HTTP,
        ...NO_TCP,
        type: config.type,
        graceMinutes: config.graceMinutes,
        pingToken,
      };
  }
};

export const httpConfig = (row: MonitorRow): HttpConfig => ({
  type: "http",
  url: row.url,
  method: row.method,
  timeoutMs: row.timeoutMs,
  headers: row.headers,
  body: row.body,
  assertions: row.assertions,
  retries: row.retries,
  degradedAboveMs: row.degradedAboveMs,
  checkExpiry: row.checkExpiry,
});

export const tcpConfig = (row: MonitorRow): TcpConfig => ({
  type: "tcp",
  host: row.host,
  port: row.port,
  timeoutMs: row.timeoutMs,
  retries: row.retries,
  degradedAboveMs: row.degradedAboveMs,
  checkExpiry: row.checkExpiry,
});

/** What the scheduler probes for an HTTP or TCP monitor's row. */
export const probeConfig = (row: MonitorRow): ProbeConfig =>
  row.type === "tcp" ? tcpConfig(row) : httpConfig(row);

export const toMonitor = (row: MonitorRow): Monitor => ({
  id: row.id,
  name: row.name,
  intervalMinutes: row.intervalMinutes,
  config:
    row.type === "http"
      ? httpConfig(row)
      : row.type === "tcp"
        ? tcpConfig(row)
        : {
            type: row.type,
            graceMinutes: row.graceMinutes,
            // Every heartbeat is written with a token (`configColumns`).
            pingToken: row.pingToken ?? "",
            lastPingAt: row.lastPingAt,
            dueAt: row.nextCheckAt,
          },
  paused: row.paused,
  status: row.status,
  lastCheckedAt: row.lastCheckedAt,
  lastLatencyMs: row.lastLatencyMs,
  lastError: row.lastError,
  createdAt: row.createdAt,
});

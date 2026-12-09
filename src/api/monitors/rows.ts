// A monitor's type-specific settings to and from its row. The row has every type's columns
// (`schema.ts`); a monitor writes its own and neutral values in the others, so a row never keeps
// stale settings of a type it no longer has.
import type { SQL } from "drizzle-orm";

import type { HttpConfig, Monitor, MonitorConfig } from "#/contracts/monitors.ts";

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
} as const;

const NO_HEARTBEAT = { pingToken: null, graceMinutes: 0, lastPingAt: null } as const;

/**
 * The columns `config` sets. `pingToken` is a heartbeat's token: a new one on insert, and on update
 * an expression that keeps the one it has, so editing a heartbeat does not change its URL.
 */
export const configColumns = (config: MonitorConfig, pingToken: string | SQL) =>
  config.type === "http"
    ? { ...config, ...NO_HEARTBEAT }
    : { ...NO_HTTP, type: config.type, graceMinutes: config.graceMinutes, pingToken };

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
});

export const toMonitor = (row: MonitorRow): Monitor => ({
  id: row.id,
  name: row.name,
  intervalMinutes: row.intervalMinutes,
  config:
    row.type === "http"
      ? httpConfig(row)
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

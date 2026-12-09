// D1 tables. Change a table here and the next `vp run dev` or `vp run deploy` writes the migration
// into `migrations/` (`Drizzle.Schema` in Database.ts); commit it. Never edit a committed one.
//
// Times are epoch milliseconds (integers), the same numbers the contracts carry.
import { defineRelations, sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { MonitorMethod, MonitorStatus, MonitorType } from "#/contracts/monitors.ts";
import type { Assertion, RequestHeader } from "#/contracts/monitors.ts";
import type { ChannelConfig } from "#/contracts/notifications.ts";

/**
 * One row per monitor, whatever its type: the shared columns, then each type's own. The columns of
 * another type hold neutral values (`monitors/rows.ts` writes and reads them). Changing a column
 * here to nullable, or adding a CHECK, would make the migration rebuild the table, and on D1,
 * which always enforces foreign keys, dropping the old table cascades to every check and incident.
 */
export const monitors = sqliteTable(
  "monitors",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    type: text({ enum: MonitorType.literals }).notNull().default("http"),
    // HTTP: what to request and how to judge the answer.
    url: text().notNull(),
    method: text({ enum: MonitorMethod.literals }).notNull(),
    intervalMinutes: integer().notNull(),
    timeoutMs: integer().notNull(),
    /** Decoded with `MonitorInput` on save; values may hold credentials. */
    headers: text({ mode: "json" }).$type<ReadonlyArray<RequestHeader>>().notNull().default([]),
    body: text(),
    /** Decoded with `MonitorInput` on save. */
    assertions: text({ mode: "json" }).$type<ReadonlyArray<Assertion>>().notNull().default([]),
    retries: integer().notNull().default(0),
    degradedAboveMs: integer(),
    // Heartbeat: the secret in its ping URL, how late a ping may be, and when the last one came.
    pingToken: text(),
    graceMinutes: integer().notNull().default(0),
    lastPingAt: integer(),
    paused: integer({ mode: "boolean" }).notNull().default(false),
    status: text({ enum: MonitorStatus.literals }).notNull().default("pending"),
    lastCheckedAt: integer(),
    lastLatencyMs: integer(),
    lastError: text(),
    /**
     * When the scheduler next probes it; 0 for "on the next run". A heartbeat's deadline: the minute
     * cron marks it down once this passes without a ping (`heartbeats/heartbeat.ts`).
     */
    nextCheckAt: integer().notNull().default(0),
    /**
     * Today's checks so far, kept by the check batch so readers never count today's raw checks
     * (`checks/rollup.ts`, `countCheck`). `countedDay` is the UTC midnight they belong to.
     */
    countedDay: integer().notNull().default(0),
    dayTotal: integer().notNull().default(0),
    dayUp: integer().notNull().default(0),
    dayDegraded: integer().notNull().default(0),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (table) => [
    index("monitors_due_idx").on(table.paused, table.nextCheckAt),
    // Several NULLs are allowed: only heartbeats have a token.
    uniqueIndex("monitors_ping_token_idx").on(table.pingToken),
  ],
);

export const checks = sqliteTable(
  "checks",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    checkedAt: integer().notNull(),
    ok: integer({ mode: "boolean" }).notNull(),
    /** Passed, but slower than the monitor's degraded threshold. */
    degraded: integer({ mode: "boolean" }).notNull().default(false),
    statusCode: integer(),
    latencyMs: integer(),
    error: text(),
  },
  (table) => [
    index("checks_monitor_checked_idx").on(table.monitorId, table.checkedAt),
    index("checks_checked_idx").on(table.checkedAt),
  ],
);

/**
 * One row per monitor per UTC day that ended, written by the daily cron (`checks/Rollups.ts`) so
 * readers spanning days do not count raw checks. Today is on the monitor row (`dayTotal`…).
 */
export const checkDays = sqliteTable(
  "check_days",
  {
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    /** UTC midnight of the day. */
    day: integer().notNull(),
    total: integer().notNull(),
    /** Checks that passed, degraded ones included. */
    up: integer().notNull(),
    degraded: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.monitorId, table.day] }),
    index("check_days_day_idx").on(table.day),
  ],
);

export const incidents = sqliteTable(
  "incidents",
  {
    id: text().primaryKey(),
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    startedAt: integer().notNull(),
    resolvedAt: integer(),
    cause: text().notNull(),
  },
  (table) => [
    // At most one open incident per monitor, so an overlapping run cannot open a second one.
    uniqueIndex("incidents_open_idx")
      .on(table.monitorId)
      .where(sql`${table.resolvedAt} IS NULL`),
    index("incidents_started_idx").on(table.startedAt),
    index("incidents_monitor_started_idx").on(table.monitorId, table.startedAt),
  ],
);

/** Public pages at `/status/<slug>`. */
export const statusPages = sqliteTable(
  "status_pages",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    slug: text().notNull(),
    enabled: integer({ mode: "boolean" }).notNull(),
    /** A data URL (`StatusPageLogo`), or null for the app's own mark. */
    logo: text(),
    showPoweredBy: integer({ mode: "boolean" }).notNull(),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (table) => [uniqueIndex("status_pages_slug_idx").on(table.slug)],
);

/** Which monitors each status page lists. */
export const statusPageMonitors = sqliteTable(
  "status_page_monitors",
  {
    pageId: text()
      .notNull()
      .references(() => statusPages.id, { onDelete: "cascade" }),
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.pageId, table.monitorId] }),
    index("status_page_monitors_monitor_idx").on(table.monitorId),
  ],
);

/** One row, `id` 1, written by the settings page; absent until the first save. */
export const settings = sqliteTable("settings", {
  id: integer().primaryKey(),
  checkRetentionDays: integer().notNull(),
  incidentRetentionDays: integer().notNull(),
  updatedAt: integer().notNull(),
});

export const channels = sqliteTable("channels", {
  id: text().primaryKey(),
  name: text().notNull(),
  /** Decoded with `ChannelConfig` when the channel is saved; holds provider secrets. */
  config: text({ mode: "json" }).$type<ChannelConfig>().notNull(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
});

/** Which channels announce which monitors. */
export const monitorChannels = sqliteTable(
  "monitor_channels",
  {
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    channelId: text()
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.monitorId, table.channelId] }),
    index("monitor_channels_channel_idx").on(table.channelId),
  ],
);

/**
 * Alerts waiting to be sent: written in the same batch as the status change, deleted once sent.
 * A failed send waits `nextAttemptAt` and tries again.
 */
export const deliveries = sqliteTable(
  "deliveries",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    channelId: text()
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    status: text({ enum: ["up", "down"] }).notNull(),
    at: integer().notNull(),
    /** Why the monitor went down; null for a recovery. */
    cause: text(),
    attempts: integer().notNull().default(0),
    nextAttemptAt: integer().notNull(),
  },
  (table) => [index("deliveries_due_idx").on(table.nextAttemptAt)],
);

export const relations = defineRelations({ monitors, checks, incidents }, (r) => ({
  incidents: {
    monitor: r.one.monitors({ from: r.incidents.monitorId, to: r.monitors.id, optional: false }),
  },
}));

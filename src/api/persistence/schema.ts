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

import { ExpiryKind, MonitorMethod, MonitorStatus, MonitorType } from "#/contracts/monitors.ts";
import type { Assertion, RequestHeader } from "#/contracts/monitors.ts";
import { IncidentImpact, IncidentState } from "#/contracts/incidents.ts";
import type { MaintenanceSchedule } from "#/contracts/maintenance.ts";
import type { ChannelConfig } from "#/contracts/notifications.ts";

/** What an `expiring` alert is about. */
export interface ExpiringItem {
  readonly kind: ExpiryKind;
  readonly target: string;
  readonly expiresAt: number;
}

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
    // HTTP and TCP.
    retries: integer().notNull().default(0),
    degradedAboveMs: integer(),
    /** Watched by the daily expiry check (`expiry/Expiry.ts`). */
    checkExpiry: integer({ mode: "boolean" }).notNull().default(false),
    // TCP: where to connect; `timeoutMs`, `retries` and `degradedAboveMs` are shared with HTTP.
    host: text().notNull().default(""),
    port: integer().notNull().default(0),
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
    /** Today's checks made during maintenance: not in `dayTotal`, so they never count for uptime. */
    dayMaintenance: integer().notNull().default(0),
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
    /** Made during a maintenance window: opens no outage and does not count for uptime. */
    maintenance: integer({ mode: "boolean" }).notNull().default(false),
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
    /** Checks that count for uptime: those made outside maintenance. */
    total: integer().notNull(),
    /** Checks that passed, degraded ones included. */
    up: integer().notNull(),
    degraded: integer().notNull(),
    /** Checks made during maintenance, apart from `total`. */
    maintenance: integer().notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.monitorId, table.day] }),
    index("check_days_day_idx").on(table.day),
  ],
);

/**
 * When a monitor went down and came back, opened and resolved by its checks (`checks/transition.ts`).
 * Incidents (`incidents`) are what the admin writes about them for status pages.
 */
export const outages = sqliteTable(
  "outages",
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
    // At most one open outage per monitor, so an overlapping run cannot open a second one.
    uniqueIndex("outages_open_idx")
      .on(table.monitorId)
      .where(sql`${table.resolvedAt} IS NULL`),
    index("outages_started_idx").on(table.startedAt),
    index("outages_monitor_started_idx").on(table.monitorId, table.startedAt),
  ],
);

/**
 * What the admin tells status page visitors about a problem. It shows on the pages that list one of
 * its monitors. `state` and `resolvedAt` follow its latest update (`incidents/incident.ts`).
 */
export const incidents = sqliteTable(
  "incidents",
  {
    id: text().primaryKey(),
    title: text().notNull(),
    impact: text({ enum: IncidentImpact.literals }).notNull(),
    state: text({ enum: IncidentState.literals }).notNull(),
    postmortemUrl: text(),
    startedAt: integer().notNull(),
    resolvedAt: integer(),
    updatedAt: integer().notNull(),
  },
  (table) => [
    index("incidents_started_idx").on(table.startedAt),
    // Status pages read open and recently resolved incidents only.
    index("incidents_resolved_idx").on(table.resolvedAt),
  ],
);

/** An incident's timeline, oldest first. */
export const incidentUpdates = sqliteTable(
  "incident_updates",
  {
    id: text().primaryKey(),
    incidentId: text()
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    state: text({ enum: IncidentState.literals }).notNull(),
    message: text().notNull(),
    createdAt: integer().notNull(),
  },
  (table) => [index("incident_updates_incident_idx").on(table.incidentId, table.createdAt)],
);

/** Which monitors an incident affects, and so which status pages show it. */
export const incidentMonitors = sqliteTable(
  "incident_monitors",
  {
    incidentId: text()
      .notNull()
      .references(() => incidents.id, { onDelete: "cascade" }),
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.incidentId, table.monitorId] }),
    index("incident_monitors_monitor_idx").on(table.monitorId),
  ],
);

/**
 * Planned work. While a window is active its monitors are still checked, but a failure opens no
 * outage and sends no alert, and their checks do not count for uptime (`maintenance/schedule.ts`).
 */
export const maintenanceWindows = sqliteTable(
  "maintenance_windows",
  {
    id: text().primaryKey(),
    title: text().notNull(),
    description: text().notNull(),
    /** Decoded with `MaintenanceSchedule` on save. */
    schedule: text({ mode: "json" }).$type<MaintenanceSchedule>().notNull(),
    /**
     * When a one-off window ends; null for a weekly one, which never does. The minute cron reads
     * only windows that have not ended, through this index.
     */
    endsAt: integer(),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (table) => [index("maintenance_windows_ends_idx").on(table.endsAt)],
);

export const maintenanceMonitors = sqliteTable(
  "maintenance_monitors",
  {
    windowId: text()
      .notNull()
      .references(() => maintenanceWindows.id, { onDelete: "cascade" }),
    monitorId: text()
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.windowId, table.monitorId] }),
    index("maintenance_monitors_monitor_idx").on(table.monitorId),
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
  outageRetentionDays: integer().notNull(),
  updatedAt: integer().notNull(),
});

/**
 * The Cloudflare Access application that may sign the admin in (`auth/CloudflareAccess.ts`). One
 * row, `id` 1, written from the settings page; no row means Access sign-in is off.
 */
export const cloudflareAccess = sqliteTable("cloudflare_access", {
  id: integer().primaryKey(),
  teamDomain: text().notNull(),
  aud: text().notNull(),
  updatedAt: integer().notNull(),
});

/** Read-only API tokens (`tokens/ApiTokens.ts`). The token itself is never stored, only its hash. */
export const apiTokens = sqliteTable(
  "api_tokens",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    prefix: text().notNull(),
    /** SHA-256 of the whole token, hex. */
    hash: text().notNull(),
    createdAt: integer().notNull(),
    /** Updated at most every few minutes, so a busy token does not write on every request. */
    lastUsedAt: integer(),
  },
  (table) => [uniqueIndex("api_tokens_hash_idx").on(table.hash)],
);

/**
 * The daily expiry check of a domain or certificate (`expiry/Expiry.ts`), keyed by what it reads
 * so monitors watching the same one share a lookup. Rows no monitor watches any more are deleted.
 */
export const expiryChecks = sqliteTable(
  "expiry_checks",
  {
    kind: text({ enum: ExpiryKind.literals }).notNull(),
    /** The registered domain, or the certificate's `host:port`. */
    target: text().notNull(),
    /** The last date read; kept through a failed check so a renewal is told apart. */
    expiresAt: integer(),
    /** The registrar, or the certificate's issuer. */
    detail: text(),
    error: text(),
    /** 0 until first checked; the daily run takes the oldest first. */
    checkedAt: integer().notNull().default(0),
    /** The smallest alert threshold, in days, already sent for `expiresAt` (`expiry/rule.ts`). */
    alertedDays: integer(),
  },
  (table) => [
    primaryKey({ columns: [table.kind, table.target] }),
    index("expiry_checks_checked_idx").on(table.checkedAt),
  ],
);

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
    /** `expiring`: a domain or certificate watched by the monitor nears its expiry. */
    status: text({ enum: ["up", "down", "expiring"] }).notNull(),
    at: integer().notNull(),
    /** Why the monitor went down; null otherwise. */
    cause: text(),
    /** What is expiring, for an `expiring` alert. */
    expiry: text({ mode: "json" }).$type<ExpiringItem>(),
    attempts: integer().notNull().default(0),
    nextAttemptAt: integer().notNull(),
  },
  (table) => [index("deliveries_due_idx").on(table.nextAttemptAt)],
);

export const relations = defineRelations({ monitors, checks, outages }, (r) => ({
  outages: {
    monitor: r.one.monitors({ from: r.outages.monitorId, to: r.monitors.id, optional: false }),
  },
}));

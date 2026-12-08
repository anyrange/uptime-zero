// D1 tables. Change a table here and the next `vp run dev` or `vp run deploy` writes the migration
// into `migrations/` (`Drizzle.Schema` in Database.ts); commit it. Never edit a committed one.
//
// Times are epoch milliseconds (integers), the same numbers the contracts carry.
import { defineRelations, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const monitors = sqliteTable(
  "monitors",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    url: text().notNull(),
    method: text({ enum: ["GET", "HEAD"] }).notNull(),
    intervalMinutes: integer().notNull(),
    timeoutMs: integer().notNull(),
    public: integer({ mode: "boolean" }).notNull(),
    paused: integer({ mode: "boolean" }).notNull().default(false),
    status: text({ enum: ["pending", "up", "down"] })
      .notNull()
      .default("pending"),
    lastCheckedAt: integer(),
    lastLatencyMs: integer(),
    lastError: text(),
    /** When the scheduler next probes it; 0 for "on the next run". */
    nextCheckAt: integer().notNull().default(0),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (table) => [index("monitors_due_idx").on(table.paused, table.nextCheckAt)],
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
    statusCode: integer(),
    latencyMs: integer(),
    error: text(),
  },
  (table) => [
    index("checks_monitor_checked_idx").on(table.monitorId, table.checkedAt),
    index("checks_checked_idx").on(table.checkedAt),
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
  ],
);

export const relations = defineRelations({ monitors, checks, incidents }, (r) => ({
  incidents: {
    monitor: r.one.monitors({ from: r.incidents.monitorId, to: r.monitors.id, optional: false }),
  },
}));

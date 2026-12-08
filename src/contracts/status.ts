import * as Schema from "effect/Schema";

import { MonitorStatus, Uptime } from "./monitors.ts";

/** Days of history on the public status page. Checks older than the retention setting are gone. */
export const STATUS_PAGE_DAYS = 30;

export const StatusDay = Schema.Struct({
  /** UTC midnight of the day, epoch milliseconds. */
  day: Schema.Number,
  total: Schema.Number,
  up: Schema.Number,
});
export type StatusDay = typeof StatusDay.Type;

/** A public monitor as anyone may see it: no URL, no error text. */
export const StatusMonitor = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  status: MonitorStatus,
  paused: Schema.Boolean,
  uptime: Uptime,
  /** Only days with at least one check, oldest first. */
  days: Schema.Array(StatusDay),
});
export type StatusMonitor = typeof StatusMonitor.Type;

export const StatusPage = Schema.Struct({
  monitors: Schema.Array(StatusMonitor),
  generatedAt: Schema.Number,
});
export type StatusPage = typeof StatusPage.Type;

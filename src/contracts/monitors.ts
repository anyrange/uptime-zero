// What the server and the browser agree a monitor, a check and an incident are. Both ends decode
// every value through these schemas, so they stay free of server-only and browser-only imports.
import * as Schema from "effect/Schema";

/** Monitors are probed by a cron that fires once a minute, so intervals are whole minutes. */
export const MIN_INTERVAL_MINUTES = 1;
export const MAX_INTERVAL_MINUTES = 1440;
export const MIN_TIMEOUT_MS = 1000;
/** A free-plan Worker waits on the network for free, but a slow target holds up the whole run. */
export const MAX_TIMEOUT_MS = 30_000;

export const MonitorMethod = Schema.Literals(["GET", "HEAD"]);
export type MonitorMethod = typeof MonitorMethod.Type;

/** `pending` until the first check; a paused monitor keeps the status it had. */
export const MonitorStatus = Schema.Literals(["pending", "up", "down"]);
export type MonitorStatus = typeof MonitorStatus.Type;

export const isHttpUrl = Schema.makeFilter<string>((value) => {
  if (!URL.canParse(value)) {
    return false;
  }
  const { protocol } = new URL(value);
  return protocol === "http:" || protocol === "https:";
});

/**
 * What a person sets on a monitor. Checks carry no custom messages: the form names each invalid
 * field in its own words (Paraglide), and the server only needs to reject.
 */
export const MonitorInput = Schema.Struct({
  name: Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(100)),
  url: Schema.Trimmed.check(isHttpUrl, Schema.isMaxLength(2048)),
  method: MonitorMethod,
  intervalMinutes: Schema.Int.check(
    Schema.isBetween({ minimum: MIN_INTERVAL_MINUTES, maximum: MAX_INTERVAL_MINUTES }),
  ),
  timeoutMs: Schema.Int.check(
    Schema.isBetween({ minimum: MIN_TIMEOUT_MS, maximum: MAX_TIMEOUT_MS }),
  ),
  /** Listed on the public status page. */
  public: Schema.Boolean,
});
export type MonitorInput = typeof MonitorInput.Type;

// Times travel as epoch milliseconds: the same number in D1, on the wire and in `Date`.
export const Monitor = Schema.Struct({
  ...MonitorInput.fields,
  id: Schema.String,
  paused: Schema.Boolean,
  status: MonitorStatus,
  lastCheckedAt: Schema.NullOr(Schema.Number),
  lastLatencyMs: Schema.NullOr(Schema.Number),
  lastError: Schema.NullOr(Schema.String),
  createdAt: Schema.Number,
});
export type Monitor = typeof Monitor.Type;

export const Check = Schema.Struct({
  checkedAt: Schema.Number,
  ok: Schema.Boolean,
  statusCode: Schema.NullOr(Schema.Number),
  latencyMs: Schema.NullOr(Schema.Number),
  error: Schema.NullOr(Schema.String),
});
export type Check = typeof Check.Type;

export const Incident = Schema.Struct({
  id: Schema.String,
  monitorId: Schema.String,
  monitorName: Schema.String,
  startedAt: Schema.Number,
  /** `null` while the incident is open. */
  resolvedAt: Schema.NullOr(Schema.Number),
  cause: Schema.String,
});
export type Incident = typeof Incident.Type;

/** Share of successful checks in a window; `null` when nothing was checked in it. */
export const Uptime = Schema.NullOr(Schema.Number);

export const MonitorSummary = Schema.Struct({
  monitor: Monitor,
  uptime24h: Uptime,
  /** The latest checks, oldest first. */
  recentChecks: Schema.Array(Check),
});
export type MonitorSummary = typeof MonitorSummary.Type;

export const MonitorDetail = Schema.Struct({
  monitor: Monitor,
  uptime24h: Uptime,
  uptime7d: Uptime,
  uptime30d: Uptime,
  /** The latest checks, newest first. */
  checks: Schema.Array(Check),
  incidents: Schema.Array(Incident),
});
export type MonitorDetail = typeof MonitorDetail.Type;

export class MonitorNotFound extends Schema.TaggedError<MonitorNotFound>()("MonitorNotFound", {
  id: Schema.String,
}) {}

/** Monitors one import may create: one D1 batch, kept well inside a request's limits. */
export const MAX_IMPORTED_MONITORS = 200;

/** The file the settings page exports and imports: monitor definitions without their history. */
export const MonitorExport = Schema.Struct({
  version: Schema.Literal(1),
  monitors: Schema.Array(MonitorInput).check(Schema.isMaxLength(MAX_IMPORTED_MONITORS)),
});
export type MonitorExport = typeof MonitorExport.Type;

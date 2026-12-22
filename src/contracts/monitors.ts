// What the server and the browser agree a monitor, a check and an outage are. Both ends decode
// every value through these schemas, so they stay free of server-only and browser-only imports.
import * as Schema from "effect/Schema";

/** Monitors are probed by a cron that fires once a minute, so intervals are whole minutes. */
export const MIN_INTERVAL_MINUTES = 1;
export const MAX_INTERVAL_MINUTES = 1440;
export const MIN_TIMEOUT_MS = 1000;
/** A free-plan Worker waits on the network for free, but a slow target holds up the whole run. */
export const MAX_TIMEOUT_MS = 30_000;

export const MonitorMethod = Schema.Literals([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
]);
export type MonitorMethod = typeof MonitorMethod.Type;

/** Methods that send no request body. */
export const isBodilessMethod = (method: MonitorMethod) => method === "GET" || method === "HEAD";

/**
 * `pending` until the first check; a paused monitor keeps the status it had. `degraded` passed
 * every assertion but answered slower than the monitor's threshold: it counts as up for uptime and
 * outages, and only shows in the UI. `maintenance` was checked during a maintenance window, which
 * opens no outage; `down` means an open outage, even during maintenance.
 */
export const MonitorStatus = Schema.Literals(["pending", "up", "degraded", "down", "maintenance"]);
export type MonitorStatus = typeof MonitorStatus.Type;

/** What one check concluded. */
export type CheckOutcome = "up" | "degraded" | "down";

export const MAX_RETRIES = 3;
export const MAX_HEADERS = 20;
export const MAX_ASSERTIONS = 10;
/** A request body is sent with every check; keep it a probe, not an upload. */
export const MAX_REQUEST_BODY_LENGTH = 16_384;

export const isHttpUrl = Schema.makeFilter<string>((value) => {
  if (!URL.canParse(value)) {
    return false;
  }
  const { protocol } = new URL(value);
  return protocol === "http:" || protocol === "https:";
});

/**
 * A request header. It may carry credentials, so it is never logged or written into an error.
 * The name is an HTTP token and the value has no line breaks, so `fetch` cannot reject it.
 */
export const RequestHeader = Schema.Struct({
  name: Schema.Trimmed.check(
    Schema.isPattern(/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/),
    Schema.isMaxLength(256),
  ),
  value: Schema.String.check(Schema.isPattern(/^[^\r\n]*$/), Schema.isMaxLength(2048)),
});
export type RequestHeader = typeof RequestHeader.Type;

/** A dotted path into a JSON body: `data.status`, `items.0.id`. */
export const JsonPath = Schema.Trimmed.check(
  Schema.isPattern(/^[^.\s]+(?:\.[^.\s]+)*$/),
  Schema.isMaxLength(256),
);

const StatusCode = Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 599 }));
const AssertionText = Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(1024));

/**
 * One rule a response must pass to count as up. Without a status rule, 2xx and 3xx pass.
 * Body rules make the check read the response body (up to 1 MB).
 */
export const Assertion = Schema.Union([
  /** The final status, after redirects, is from `min` to `max`; equal bounds mean "equals". */
  Schema.Struct({ type: Schema.Literal("status"), min: StatusCode, max: StatusCode }).check(
    Schema.makeFilter((rule) => rule.min <= rule.max),
  ),
  Schema.Struct({
    type: Schema.Literal("body"),
    operator: Schema.Literals(["contains", "not-contains"]),
    value: AssertionText,
  }),
  /**
   * The value at `path` equals `value`: a string compares as is, anything else as its JSON text,
   * so `true`, `42` and `null` match those values.
   */
  Schema.Struct({ type: Schema.Literal("json"), path: JsonPath, value: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("latency"),
    belowMs: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_TIMEOUT_MS })),
  }),
]);
export type Assertion = typeof Assertion.Type;
export type AssertionType = Assertion["type"];

/** GET and HEAD requests carry no body. */
export const bodyFitsMethod = Schema.makeFilter(
  (input: { readonly method: MonitorMethod; readonly body: string | null }) =>
    input.body === null || !isBodilessMethod(input.method),
);

/**
 * What a monitor watches: the app requests a URL, opens a TCP connection, or a job pings the app.
 */
export const MonitorType = Schema.Literals(["http", "tcp", "heartbeat"]);
export type MonitorType = typeof MonitorType.Type;

/** The app sends a request every interval and judges the answer. */
export const HttpConfig = Schema.Struct({
  type: Schema.Literal("http"),
  url: Schema.Trimmed.check(isHttpUrl, Schema.isMaxLength(2048)),
  method: MonitorMethod,
  timeoutMs: Schema.Int.check(
    Schema.isBetween({ minimum: MIN_TIMEOUT_MS, maximum: MAX_TIMEOUT_MS }),
  ),
  headers: Schema.Array(RequestHeader).check(Schema.isMaxLength(MAX_HEADERS)),
  /** Sent as is; only with a method that has a body. */
  body: Schema.NullOr(Schema.String.check(Schema.isMaxLength(MAX_REQUEST_BODY_LENGTH))),
  /** Every rule must pass. */
  assertions: Schema.Array(Assertion).check(Schema.isMaxLength(MAX_ASSERTIONS)),
  /** Failed checks run again this many times before the failure counts. */
  retries: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: MAX_RETRIES })),
  /** A passing check slower than this is degraded; `null` never degrades. */
  degradedAboveMs: Schema.NullOr(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_TIMEOUT_MS })),
  ),
  /** Read the domain's registration and the TLS certificate's expiry daily, and alert before. */
  checkExpiry: Schema.Boolean,
}).check(bodyFitsMethod);
export type HttpConfig = typeof HttpConfig.Type;

/** Cloudflare blocks outbound connections to port 25 (SMTP) from Workers. */
export const BLOCKED_TCP_PORT = 25;

/** A host name, an IPv4 address, or an IPv6 address without brackets. */
export const Hostname = Schema.Trimmed.check(
  Schema.isPattern(/^(?:[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.?|[0-9A-Fa-f.]*:[0-9A-Fa-f:.]*)$/),
  Schema.isMaxLength(253),
);

export const TcpPort = Schema.Int.check(
  Schema.isBetween({ minimum: 1, maximum: 65_535 }),
  Schema.makeFilter((port: number) => port !== BLOCKED_TCP_PORT),
);

/**
 * The app opens a TCP connection every interval and hangs up once it is open; nothing is sent.
 * Workers cannot connect to port 25, nor, usually, to addresses proxied by Cloudflare.
 */
export const TcpConfig = Schema.Struct({
  type: Schema.Literal("tcp"),
  host: Hostname,
  port: TcpPort,
  timeoutMs: HttpConfig.fields.timeoutMs,
  retries: HttpConfig.fields.retries,
  /** A connection slower to open than this is degraded; `null` never degrades. */
  degradedAboveMs: HttpConfig.fields.degradedAboveMs,
  /** Read the host's domain registration expiry daily, and alert before. */
  checkExpiry: Schema.Boolean,
});
export type TcpConfig = typeof TcpConfig.Type;

/** What the scheduler probes. */
export type ProbeConfig = HttpConfig | TcpConfig;

export const MIN_GRACE_MINUTES = 1;
export const MAX_GRACE_MINUTES = 1440;

/**
 * A job calls the monitor's ping URL every interval; it is down once a ping is more than the grace
 * period late. Checked by the minute cron, so the grace is whole minutes and at least one.
 */
export const HeartbeatConfig = Schema.Struct({
  type: Schema.Literal("heartbeat"),
  graceMinutes: Schema.Int.check(
    Schema.isBetween({ minimum: MIN_GRACE_MINUTES, maximum: MAX_GRACE_MINUTES }),
  ),
});
export type HeartbeatConfig = typeof HeartbeatConfig.Type;

/** What a monitor's type needs, tagged by `type`. A new type is one more member. */
export const MonitorConfig = Schema.Union([HttpConfig, TcpConfig, HeartbeatConfig]);
export type MonitorConfig = typeof MonitorConfig.Type;

/**
 * What a person sets on a monitor. Checks carry no custom messages: the form names each invalid
 * field in its own words (Paraglide), and the server only needs to reject.
 */
export const MonitorInput = Schema.Struct({
  name: Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(100)),
  /** How often it is checked, or, for a heartbeat, how often its job pings. */
  intervalMinutes: Schema.Int.check(
    Schema.isBetween({ minimum: MIN_INTERVAL_MINUTES, maximum: MAX_INTERVAL_MINUTES }),
  ),
  config: MonitorConfig,
});
export type MonitorInput = typeof MonitorInput.Type;

/** A heartbeat as the admin reads it: its settings and where its pings stand. */
export const HeartbeatState = Schema.Struct({
  ...HeartbeatConfig.fields,
  /** The secret in its ping URL, `/ping/<token>`. */
  pingToken: Schema.String,
  lastPingAt: Schema.NullOr(Schema.Number),
  /** It is late, and marked down, once this passes without a ping. */
  dueAt: Schema.Number,
});
export type HeartbeatState = typeof HeartbeatState.Type;

// Times travel as epoch milliseconds: the same number in D1, on the wire and in `Date`.
export const Monitor = Schema.Struct({
  ...MonitorInput.fields,
  config: Schema.Union([HttpConfig, TcpConfig, HeartbeatState]),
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
  /** Passed every assertion. */
  ok: Schema.Boolean,
  /** Passed, but slower than the monitor's degraded threshold. */
  degraded: Schema.Boolean,
  /** Made during maintenance: it does not count for uptime. */
  maintenance: Schema.Boolean,
  statusCode: Schema.NullOr(Schema.Number),
  latencyMs: Schema.NullOr(Schema.Number),
  error: Schema.NullOr(Schema.String),
});
export type Check = typeof Check.Type;

/** A time a monitor was down, opened and resolved by its checks. */
export const Outage = Schema.Struct({
  id: Schema.String,
  monitorId: Schema.String,
  monitorName: Schema.String,
  startedAt: Schema.Number,
  /** `null` while the outage is open. */
  resolvedAt: Schema.NullOr(Schema.Number),
  cause: Schema.String,
});
export type Outage = typeof Outage.Type;

/**
 * Share of successful checks in a window, leaving out checks made during maintenance; `null` when
 * nothing was checked in it.
 */
export const Uptime = Schema.NullOr(Schema.Number);

export const MonitorSummary = Schema.Struct({
  monitor: Monitor,
  /** The last 7 UTC days, today included. */
  uptime7d: Uptime,
  /** The latest checks, oldest first. */
  recentChecks: Schema.Array(Check),
});
export type MonitorSummary = typeof MonitorSummary.Type;

/** What the daily expiry check reads: a domain's registration, or a TLS certificate. */
export const ExpiryKind = Schema.Literals(["domain", "certificate"]);
export type ExpiryKind = typeof ExpiryKind.Type;

/**
 * Days before expiry at which an alert goes out, once each per expiry date; the page warns from the
 * first. A certificate's start later: automatic renewal replaces a 90-day one about 30 days before
 * it expires, so an alert before that would go out for healthy certificates too.
 */
export const EXPIRY_ALERT_DAYS = {
  domain: [30, 14, 3],
  certificate: [14, 7, 3],
} as const satisfies Record<ExpiryKind, ReadonlyArray<number>>;

/** The expiry check of one domain or certificate, shared by every monitor that watches it. */
export const ExpiryCheck = Schema.Struct({
  kind: ExpiryKind,
  /** The registered domain (`acme.dev`), or the certificate's `host:port`. */
  target: Schema.String,
  /** The last date read; not current while `error` is set. */
  expiresAt: Schema.NullOr(Schema.Number),
  /** The registrar, or the certificate's issuer. */
  detail: Schema.NullOr(Schema.String),
  /** Why the last check could not read the date. */
  error: Schema.NullOr(Schema.String),
  /** `null` until the daily check first reads it. */
  checkedAt: Schema.NullOr(Schema.Number),
});
export type ExpiryCheck = typeof ExpiryCheck.Type;

export const MonitorDetail = Schema.Struct({
  monitor: Monitor,
  /** Uptime over UTC calendar days, today included. */
  uptimeToday: Uptime,
  uptime7d: Uptime,
  uptime30d: Uptime,
  /** The latest checks, newest first. */
  checks: Schema.Array(Check),
  outages: Schema.Array(Outage),
  /** Its domain and certificate checks when it watches expiry; empty otherwise. */
  expiry: Schema.Array(ExpiryCheck),
});
export type MonitorDetail = typeof MonitorDetail.Type;

export class MonitorNotFound extends Schema.TaggedError<MonitorNotFound>()("MonitorNotFound", {
  id: Schema.String,
}) {}

/** Monitors one import may create: one D1 batch, kept well inside a request's limits. */
export const MAX_IMPORTED_MONITORS = 200;

/**
 * The file the settings page exports and imports: monitor definitions without their history.
 * Version 2 nests each type's settings under `config`. A heartbeat gets a new ping token on import.
 */
export const MonitorExport = Schema.Struct({
  version: Schema.Literal(2),
  monitors: Schema.Array(MonitorInput).check(Schema.isMaxLength(MAX_IMPORTED_MONITORS)),
});
export type MonitorExport = typeof MonitorExport.Type;

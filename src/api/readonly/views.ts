// What the read-only API (/api/v1/) and the MCP tools answer. These shapes are a public contract,
// documented in docs/architecture.md: add fields, never rename or remove one. Times are ISO 8601.
//
// A token is handed to tools and assistants, so a view leaves out what only the admin should see:
// request headers and bodies (they may hold credentials), heartbeat ping tokens, and the query and
// credentials of a monitored URL.
import type { IncidentImpact, IncidentState, IncidentSummary } from "#/contracts/incidents.ts";
import type {
  Check,
  Monitor,
  MonitorDetail,
  MonitorStatus,
  MonitorSummary,
  MonitorType,
  Outage,
} from "#/contracts/monitors.ts";
import { pageStatus } from "#/contracts/status.ts";
import type { PageStatus } from "#/contracts/status.ts";

const iso = (time: number) => new Date(time).toISOString();
const isoOrNull = (time: number | null) => (time === null ? null : iso(time));

export interface MonitorView {
  readonly id: string;
  readonly name: string;
  readonly type: MonitorType;
  /**
   * An HTTP monitor's URL without its query, fragment or credentials, a TCP monitor's `host:port`;
   * `null` for a heartbeat.
   */
  readonly target: string | null;
  readonly intervalMinutes: number;
  readonly paused: boolean;
  readonly status: MonitorStatus;
  readonly lastCheckedAt: string | null;
  readonly lastLatencyMs: number | null;
  readonly lastError: string | null;
}

export interface MonitorListView {
  readonly monitors: ReadonlyArray<MonitorView & { readonly uptime7d: number | null }>;
}

export interface CheckView {
  readonly checkedAt: string;
  readonly ok: boolean;
  readonly degraded: boolean;
  readonly maintenance: boolean;
  readonly statusCode: number | null;
  readonly latencyMs: number | null;
  readonly error: string | null;
}

export interface OutageView {
  readonly id: string;
  readonly monitorId: string;
  readonly monitorName: string;
  readonly startedAt: string;
  readonly resolvedAt: string | null;
  readonly cause: string;
}

export interface MonitorDetailView {
  readonly monitor: MonitorView;
  /** Share of checks that passed over UTC days, today included; `null` with no checks. */
  readonly uptime: {
    readonly today: number | null;
    readonly days7: number | null;
    readonly days30: number | null;
  };
  /** Newest first. */
  readonly recentChecks: ReadonlyArray<CheckView>;
  /** Newest first. */
  readonly outages: ReadonlyArray<OutageView>;
}

export interface IncidentView {
  readonly id: string;
  readonly title: string;
  readonly impact: IncidentImpact;
  readonly state: IncidentState;
  readonly startedAt: string;
  readonly resolvedAt: string | null;
  readonly monitorIds: ReadonlyArray<string>;
  readonly postmortemUrl: string | null;
}

export interface StatusView {
  /** The worst state among unpaused monitors, as on a status page. */
  readonly status: PageStatus;
  readonly monitors: {
    readonly total: number;
    readonly paused: number;
  } & Readonly<Record<MonitorStatus, number>>;
  readonly openIncidents: ReadonlyArray<IncidentView>;
  readonly generatedAt: string;
}

/** The URL without what may be secret in it. */
export function publicTarget(url: string): string {
  if (!URL.canParse(url)) {
    return "";
  }
  const parsed = new URL(url);
  return `${parsed.origin}${parsed.pathname}`;
}

/** What it watches, without secrets: a URL, a `host:port`, or nothing for a heartbeat. */
const target = (config: Monitor["config"]) => {
  switch (config.type) {
    case "http":
      return publicTarget(config.url);
    case "tcp":
      return `${config.host}:${config.port}`;
    case "heartbeat":
      return null;
  }
};

export function monitorView(monitor: Monitor): MonitorView {
  return {
    id: monitor.id,
    name: monitor.name,
    type: monitor.config.type,
    target: target(monitor.config),
    intervalMinutes: monitor.intervalMinutes,
    paused: monitor.paused,
    status: monitor.status,
    lastCheckedAt: isoOrNull(monitor.lastCheckedAt),
    lastLatencyMs: monitor.lastLatencyMs,
    lastError: monitor.lastError,
  };
}

export const monitorListView = (summaries: ReadonlyArray<MonitorSummary>): MonitorListView => ({
  monitors: summaries.map((summary) => ({
    ...monitorView(summary.monitor),
    uptime7d: summary.uptime7d,
  })),
});

const checkView = (check: Check): CheckView => ({ ...check, checkedAt: iso(check.checkedAt) });

export const outageView = (outage: Outage): OutageView => ({
  ...outage,
  startedAt: iso(outage.startedAt),
  resolvedAt: isoOrNull(outage.resolvedAt),
});

/** How many checks a monitor's detail lists: enough to see a trend, small enough for a prompt. */
export const DETAIL_CHECKS = 20;

export const monitorDetailView = (detail: MonitorDetail): MonitorDetailView => ({
  monitor: monitorView(detail.monitor),
  uptime: { today: detail.uptimeToday, days7: detail.uptime7d, days30: detail.uptime30d },
  recentChecks: detail.checks.slice(0, DETAIL_CHECKS).map(checkView),
  outages: detail.outages.map(outageView),
});

export const incidentView = (incident: IncidentSummary): IncidentView => ({
  id: incident.id,
  title: incident.title,
  impact: incident.impact,
  state: incident.state,
  startedAt: iso(incident.startedAt),
  resolvedAt: isoOrNull(incident.resolvedAt),
  monitorIds: incident.monitorIds,
  postmortemUrl: incident.postmortemUrl,
});

export function statusView(
  monitors: ReadonlyArray<Monitor>,
  openIncidents: ReadonlyArray<IncidentSummary>,
  now: number,
): StatusView {
  const count = (status: MonitorStatus) =>
    monitors.filter((monitor) => !monitor.paused && monitor.status === status).length;
  return {
    status: pageStatus(monitors).status,
    monitors: {
      total: monitors.length,
      paused: monitors.filter((monitor) => monitor.paused).length,
      pending: count("pending"),
      up: count("up"),
      degraded: count("degraded"),
      down: count("down"),
      maintenance: count("maintenance"),
    },
    openIncidents: openIncidents.map(incidentView),
    generatedAt: iso(now),
  };
}

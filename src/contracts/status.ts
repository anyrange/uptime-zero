// Status pages: public pages at `/status/<slug>`, each listing the monitors the admin picked, and
// their public feed, badge and JSON summary under `/api/status/<slug>/`.
import * as Schema from "effect/Schema";

import { IncidentImpact, IncidentState, IncidentUpdateInput } from "./incidents.ts";
import { MonitorStatus, Uptime } from "./monitors.ts";

/** Where a page answers, relative to the site. */
export const statusPagePath = (slug: string) => `/status/${slug}`;

/**
 * A page's public files, read by feed readers, READMEs and other sites rather than the app. The
 * Web worker forwards `/api/status/*` to the Api worker and caches the answers (src/proxy.ts).
 */
export const STATUS_PAGE_FILES = {
  feed: "feed.xml",
  badge: "badge.svg",
  summary: "summary.json",
} as const;
export type StatusPageFile = keyof typeof STATUS_PAGE_FILES;

export const statusPageFilePath = (slug: string, file: StatusPageFile) =>
  `/api/status/${slug}/${STATUS_PAGE_FILES[file]}`;

/**
 * How a page's services are doing overall, from its listed monitors: the worst state among the
 * unpaused ones. An outage is major when every unpaused monitor is down. `none` when the page lists
 * no monitors.
 */
export type PageStatus =
  | "none"
  | "up"
  | "degraded"
  | "partial_outage"
  | "major_outage"
  | "maintenance";

/** The page's status, and how many monitors are in that state (0 for `up` and `none`). */
export interface PageState {
  readonly status: PageStatus;
  readonly affected: number;
}

export function pageStatus(
  monitors: ReadonlyArray<{ readonly status: MonitorStatus; readonly paused: boolean }>,
): PageState {
  if (monitors.length === 0) {
    return { status: "none", affected: 0 };
  }
  const live = monitors.filter((monitor) => !monitor.paused);
  const count = (status: MonitorStatus) =>
    live.filter((monitor) => monitor.status === status).length;
  const down = count("down");
  if (down > 0) {
    return { status: down === live.length ? "major_outage" : "partial_outage", affected: down };
  }
  const degraded = count("degraded");
  if (degraded > 0) {
    return { status: "degraded", affected: degraded };
  }
  const maintenance = count("maintenance");
  return maintenance > 0
    ? { status: "maintenance", affected: maintenance }
    : { status: "up", affected: 0 };
}

/** Days of history on a status page, from daily totals kept for 90 days. */
export const STATUS_PAGE_DAYS = 30;

/** The largest logo, as a data URL: about 96 KB of image. It travels with every page view. */
export const MAX_LOGO_LENGTH = 131_072;

/** Lowercase words joined by single hyphens, so the address reads cleanly: `acme-api`. */
export const StatusPageSlug = Schema.Trimmed.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  Schema.isMaxLength(60),
);

/** An image the browser renders in an `<img>`, which never runs scripts, SVG included. */
export const StatusPageLogo = Schema.String.check(
  Schema.isPattern(/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/]+=*$/),
  Schema.isMaxLength(MAX_LOGO_LENGTH),
);

/** What the admin sets on a status page. */
export const StatusPageInput = Schema.Struct({
  /** The page's heading, and its browser title. */
  name: Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(100)),
  slug: StatusPageSlug,
  /** A disabled page answers as if it did not exist. */
  enabled: Schema.Boolean,
  logo: Schema.NullOr(StatusPageLogo),
  /** The "Powered by Uptime Zero" footer. */
  showPoweredBy: Schema.Boolean,
  /** The monitors listed on the page, shown by name. */
  monitorIds: Schema.Array(Schema.String),
});
export type StatusPageInput = typeof StatusPageInput.Type;

export const StatusPage = Schema.Struct({
  ...StatusPageInput.fields,
  id: Schema.String,
  createdAt: Schema.Number,
});
export type StatusPage = typeof StatusPage.Type;

export class StatusPageNotFound extends Schema.TaggedError<StatusPageNotFound>()(
  "StatusPageNotFound",
  {},
) {}

/** Another page already answers at this address. */
export class StatusPageSlugTaken extends Schema.TaggedError<StatusPageSlugTaken>()(
  "StatusPageSlugTaken",
  { slug: Schema.String },
) {}

export const StatusDay = Schema.Struct({
  /** UTC midnight of the day, epoch milliseconds. */
  day: Schema.Number,
  /** Checks that count for uptime: those made outside maintenance. */
  total: Schema.Number,
  /** Checks that passed, degraded ones included. */
  up: Schema.Number,
  /** Checks that passed but were slow. */
  degraded: Schema.Number,
  /** Checks made during maintenance, apart from `total`. */
  maintenance: Schema.Number,
});
export type StatusDay = typeof StatusDay.Type;

/** A listed monitor as anyone may see it: no URL, no error text. */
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

/** Resolved incidents a status page lists, from the last {@link STATUS_PAGE_DAYS} days. */
export const MAX_PAST_INCIDENTS = 10;

/** An incident as visitors see it. */
export const StatusIncident = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  impact: IncidentImpact,
  state: IncidentState,
  startedAt: Schema.Number,
  resolvedAt: Schema.NullOr(Schema.Number),
  postmortemUrl: Schema.NullOr(Schema.String),
  /** The names of the affected monitors this page lists. */
  monitors: Schema.Array(Schema.String),
});
export type StatusIncident = typeof StatusIncident.Type;

/** An open incident, with its timeline. */
export const ActiveStatusIncident = Schema.Struct({
  ...StatusIncident.fields,
  /** Newest first. */
  updates: Schema.Array(Schema.Struct({ ...IncidentUpdateInput.fields, createdAt: Schema.Number })),
});
export type ActiveStatusIncident = typeof ActiveStatusIncident.Type;

/** A maintenance window going on now or coming up, as its next occurrence. */
export const StatusMaintenance = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  description: Schema.String,
  startsAt: Schema.Number,
  endsAt: Schema.Number,
  /** The names of the monitors in it this page lists. */
  monitors: Schema.Array(Schema.String),
});
export type StatusMaintenance = typeof StatusMaintenance.Type;

/** A status page as visitors see it. */
export const PublicStatusPage = Schema.Struct({
  name: Schema.String,
  logo: Schema.NullOr(Schema.String),
  showPoweredBy: Schema.Boolean,
  monitors: Schema.Array(StatusMonitor),
  /** Open incidents, newest first. */
  activeIncidents: Schema.Array(ActiveStatusIncident),
  /** Maintenance going on now, then coming up, soonest first. */
  maintenance: Schema.Array(StatusMaintenance),
  /** Incidents resolved in the last {@link STATUS_PAGE_DAYS} days, newest first. */
  pastIncidents: Schema.Array(StatusIncident),
  generatedAt: Schema.Number,
});
export type PublicStatusPage = typeof PublicStatusPage.Type;

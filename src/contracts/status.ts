// Status pages: public pages at `/status/<slug>`, each listing the monitors the admin picked.
import * as Schema from "effect/Schema";

import { MonitorStatus, Uptime } from "./monitors.ts";

/** Days of history on a status page. Checks older than the retention setting are gone. */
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
  total: Schema.Number,
  /** Checks that passed, degraded ones included. */
  up: Schema.Number,
  /** Checks that passed but were slow. */
  degraded: Schema.Number,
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

/** A status page as visitors see it. */
export const PublicStatusPage = Schema.Struct({
  name: Schema.String,
  logo: Schema.NullOr(Schema.String),
  showPoweredBy: Schema.Boolean,
  monitors: Schema.Array(StatusMonitor),
  generatedAt: Schema.Number,
});
export type PublicStatusPage = typeof PublicStatusPage.Type;

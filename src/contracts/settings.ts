// Installation-wide settings the admin changes from the settings page.
import * as Schema from "effect/Schema";

export const MIN_RETENTION_DAYS = 1;
export const MAX_RETENTION_DAYS = 365;

const RetentionDays = Schema.Int.check(
  Schema.isBetween({ minimum: MIN_RETENTION_DAYS, maximum: MAX_RETENTION_DAYS }),
);

/** How long history is kept; the daily retention cron deletes anything older. */
export const Settings = Schema.Struct({
  checkRetentionDays: RetentionDays,
  /** Counted from when an incident resolved; open incidents are always kept. */
  incidentRetentionDays: RetentionDays,
});
export type Settings = typeof Settings.Type;

/** What a fresh installation uses: a month of checks feeds the status page and 30-day uptime. */
export const DEFAULT_SETTINGS: Settings = { checkRetentionDays: 30, incidentRetentionDays: 365 };

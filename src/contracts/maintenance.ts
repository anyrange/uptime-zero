// Maintenance windows: planned work on some monitors. During a window the monitors are still
// checked, but failures open no outage and send no alert, and the checks do not count for uptime.
import * as Schema from "effect/Schema";

const Time = Schema.Natural;

export const MAX_MAINTENANCE_MINUTES = 1440;

/**
 * When the window is: once, between two times, or every week on some days, in UTC so the cron
 * needs no time zone data. A weekly window lasts at most a day.
 */
export const MaintenanceSchedule = Schema.Union([
  Schema.Struct({ type: Schema.Literal("once"), startsAt: Time, endsAt: Time }).check(
    Schema.makeFilter((schedule) => schedule.startsAt < schedule.endsAt),
  ),
  Schema.Struct({
    type: Schema.Literal("weekly"),
    /** Days of the week in UTC, 0 for Sunday. */
    days: Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 })))
      .check(Schema.isMinLength(1), Schema.isMaxLength(7))
      .check(Schema.makeFilter((days) => new Set(days).size === days.length)),
    /** Minutes after UTC midnight. */
    startMinute: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1439 })),
    durationMinutes: Schema.Int.check(
      Schema.isBetween({ minimum: 1, maximum: MAX_MAINTENANCE_MINUTES }),
    ),
  }),
]);
export type MaintenanceSchedule = typeof MaintenanceSchedule.Type;

export const MaintenanceInput = Schema.Struct({
  title: Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(200)),
  /** Shown on status pages; may be empty. */
  description: Schema.Trimmed.check(Schema.isMaxLength(2000)),
  schedule: MaintenanceSchedule,
  monitorIds: Schema.Array(Schema.String),
});
export type MaintenanceInput = typeof MaintenanceInput.Type;

/** One time the window is on. */
export const Occurrence = Schema.Struct({ startsAt: Schema.Number, endsAt: Schema.Number });
export type Occurrence = typeof Occurrence.Type;

export const MaintenanceWindow = Schema.Struct({
  ...MaintenanceInput.fields,
  id: Schema.String,
  createdAt: Schema.Number,
  /** The occurrence going on now, else the next one; `null` once a one-off window is over. */
  next: Schema.NullOr(Occurrence),
});
export type MaintenanceWindow = typeof MaintenanceWindow.Type;

export class MaintenanceNotFound extends Schema.TaggedError<MaintenanceNotFound>()(
  "MaintenanceNotFound",
  {},
) {}

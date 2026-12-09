// Maintenance form and list helpers: a fresh window, where one stands, how its schedule reads, and
// converting between the schedule's numbers and what the form's inputs hold.
import * as Schema from "effect/Schema";

import { MaintenanceSchedule } from "#/contracts/maintenance.ts";
import type { MaintenanceInput, Occurrence } from "#/contracts/maintenance.ts";
import { formatDateTimeRange, formatList, formatWeekday } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The next full hour, for an hour: when a new one-off window is first set. */
const nextHour = (now: number) => {
  const startsAt = Math.ceil(now / HOUR) * HOUR;
  return { startsAt, endsAt: startsAt + HOUR };
};

export const newMaintenance = (now: number): MaintenanceInput => ({
  title: "",
  description: "",
  schedule: { type: "once", ...nextHour(now) },
  monitorIds: [],
});

export type MaintenancePhase = "active" | "upcoming" | "ended";

/** Where a window stands at `now`, from its current or next occurrence. */
export const maintenancePhase = (
  window: { readonly next: Occurrence | null },
  now: number,
): MaintenancePhase =>
  window.next === null ? "ended" : window.next.startsAt <= now ? "active" : "upcoming";

const pad = (value: number) => String(value).padStart(2, "0");

/** A time as a `datetime-local` input holds it: the reader's local time, to the minute. */
export function toLocalInput(epochMs: number): string {
  const date = new Date(epochMs);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A `datetime-local` value as a time; `undefined` when it is empty or invalid. */
export function fromLocalInput(value: string): number | undefined {
  const time = new Date(value).getTime();
  return value === "" || Number.isNaN(time) ? undefined : time;
}

/** Minutes after midnight as a `time` input holds them: "03:30". */
export const minutesToTime = (minutes: number) =>
  `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** A `time` input's "HH:MM" as minutes after midnight; `undefined` when it is empty. */
export function timeToMinutes(value: string): number | undefined {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  return match === null ? undefined : Number(match[1]) * 60 + Number(match[2]);
}

/** Sunday to Saturday, 0 to 6, as `Date.getUTCDay` numbers them. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/**
 * When a window is, in words: a one-off one's range in the reader's time zone, a weekly one's days
 * and times in UTC.
 */
export const scheduleLabel = (schedule: MaintenanceSchedule) =>
  schedule.type === "once"
    ? formatDateTimeRange(schedule.startsAt, schedule.endsAt)
    : m.maintenance_weekly_summary({
        days: formatList(schedule.days.map(formatWeekday)),
        start: minutesToTime(schedule.startMinute),
        end: minutesToTime((schedule.startMinute + schedule.durationMinutes) % 1440),
      });

/**
 * The schedule as the form edits it: both kinds' fields, as their inputs hold them. A one-off
 * window's times are in the reader's time zone; a weekly window's are UTC.
 */
export interface ScheduleDraft {
  readonly type: MaintenanceSchedule["type"];
  readonly startsAt: string;
  readonly endsAt: string;
  readonly days: ReadonlyArray<number>;
  readonly startTime: string;
  readonly durationMinutes: number;
}

/** A schedule's draft; the kind it is not gets defaults, in case the admin switches to it. */
export function toScheduleDraft(schedule: MaintenanceSchedule, now: number): ScheduleDraft {
  const once = schedule.type === "once" ? schedule : nextHour(now);
  // Sundays at 03:00 UTC, for an hour.
  const weekly =
    schedule.type === "weekly" ? schedule : { days: [0], startMinute: 180, durationMinutes: 60 };
  return {
    type: schedule.type,
    startsAt: toLocalInput(once.startsAt),
    endsAt: toLocalInput(once.endsAt),
    days: weekly.days,
    startTime: minutesToTime(weekly.startMinute),
    durationMinutes: weekly.durationMinutes,
  };
}

/** The schedule a draft describes; `undefined` while it is incomplete or invalid. */
export function fromScheduleDraft(draft: ScheduleDraft): MaintenanceSchedule | undefined {
  const schedule =
    draft.type === "once"
      ? {
          type: "once",
          startsAt: fromLocalInput(draft.startsAt),
          endsAt: fromLocalInput(draft.endsAt),
        }
      : {
          type: "weekly",
          days: [...draft.days].sort((a, b) => a - b),
          startMinute: timeToMinutes(draft.startTime),
          durationMinutes: draft.durationMinutes,
        };
  return Schema.is(MaintenanceSchedule)(schedule) ? schedule : undefined;
}

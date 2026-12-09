// When a maintenance window is on. Weekly windows repeat in UTC and last at most a day, so the
// occurrence covering a time started today or yesterday, and the next one starts within a week.
import type { MaintenanceSchedule, Occurrence } from "#/contracts/maintenance.ts";

import { DAY, dayOf } from "../checks/rollup.ts";

const MINUTE = 60_000;

/**
 * The occurrence going on at `now`, else the next one; `undefined` once a one-off window is over.
 * An occurrence is on from `startsAt` until just before `endsAt`.
 */
export function nextOccurrence(schedule: MaintenanceSchedule, now: number): Occurrence | undefined {
  if (schedule.type === "once") {
    return schedule.endsAt > now
      ? { startsAt: schedule.startsAt, endsAt: schedule.endsAt }
      : undefined;
  }
  const today = dayOf(now);
  // From yesterday, whose occurrence may run past midnight, to a week ahead.
  for (let offset = -1; offset <= 7; offset += 1) {
    const day = today + offset * DAY;
    if (!schedule.days.includes(new Date(day).getUTCDay())) {
      continue;
    }
    const startsAt = day + schedule.startMinute * MINUTE;
    const endsAt = startsAt + schedule.durationMinutes * MINUTE;
    if (endsAt > now) {
      return { startsAt, endsAt };
    }
  }
  return undefined;
}

export const isActive = (schedule: MaintenanceSchedule, now: number) => {
  const occurrence = nextOccurrence(schedule, now);
  return occurrence !== undefined && occurrence.startsAt <= now;
};

/** The `endsAt` column: when a one-off window ends; null for a weekly one, which never does. */
export const endsAtColumn = (schedule: MaintenanceSchedule) =>
  schedule.type === "once" ? schedule.endsAt : null;

/** The monitors in an active window at `now`, from each window's links. */
export function monitorsInMaintenance(
  links: ReadonlyArray<{ readonly schedule: MaintenanceSchedule; readonly monitorId: string }>,
  now: number,
): ReadonlySet<string> {
  return new Set(
    links.filter((link) => isActive(link.schedule, now)).map((link) => link.monitorId),
  );
}

import { describe, expect, it } from "vite-plus/test";

import { endsAtColumn, isActive, monitorsInMaintenance, nextOccurrence } from "./schedule.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// Wednesday 2026-12-09, 00:00 UTC.
const wednesday = Date.UTC(2026, 11, 9);

describe("a one-off window", () => {
  const schedule = {
    type: "once",
    startsAt: wednesday + HOUR,
    endsAt: wednesday + 2 * HOUR,
  } as const;

  it("is upcoming, then on from its start until just before its end", () => {
    expect(isActive(schedule, wednesday)).toBe(false);
    expect(nextOccurrence(schedule, wednesday)).toEqual({
      startsAt: schedule.startsAt,
      endsAt: schedule.endsAt,
    });
    expect(isActive(schedule, wednesday + HOUR)).toBe(true);
    expect(isActive(schedule, wednesday + 2 * HOUR - 1)).toBe(true);
    expect(isActive(schedule, wednesday + 2 * HOUR)).toBe(false);
  });

  it("has no occurrence once over", () => {
    expect(nextOccurrence(schedule, wednesday + 2 * HOUR)).toBeUndefined();
  });

  it("keeps its end in the indexed column", () => {
    expect(endsAtColumn(schedule)).toBe(schedule.endsAt);
  });
});

describe("a weekly window", () => {
  // Sundays and Wednesdays, 03:00 to 03:30 UTC.
  const schedule = {
    type: "weekly",
    days: [0, 3],
    startMinute: 3 * 60,
    durationMinutes: 30,
  } as const;

  it("is on during its days' slot only", () => {
    expect(isActive(schedule, wednesday + 3 * HOUR)).toBe(true);
    expect(isActive(schedule, wednesday + 3 * HOUR + 29 * MINUTE)).toBe(true);
    expect(isActive(schedule, wednesday + 3 * HOUR + 30 * MINUTE)).toBe(false);
    expect(isActive(schedule, wednesday + 2 * HOUR)).toBe(false);
    // Thursday at 03:10.
    expect(isActive(schedule, wednesday + DAY + 3 * HOUR + 10 * MINUTE)).toBe(false);
  });

  it("names the next occurrence, days ahead", () => {
    // Thursday: next is Sunday 2026-12-13, 03:00.
    const sunday = wednesday + 4 * DAY;
    expect(nextOccurrence(schedule, wednesday + DAY)).toEqual({
      startsAt: sunday + 3 * HOUR,
      endsAt: sunday + 3 * HOUR + 30 * MINUTE,
    });
  });

  it("runs past midnight into the next day", () => {
    const late = { type: "weekly", days: [2], startMinute: 23 * 60, durationMinutes: 120 } as const;
    // Tuesday 23:00 to Wednesday 01:00.
    expect(isActive(late, wednesday + 30 * MINUTE)).toBe(true);
    expect(isActive(late, wednesday + HOUR)).toBe(false);
  });

  it("never ends, so the indexed column is null", () => {
    expect(endsAtColumn(schedule)).toBeNull();
  });
});

describe("monitorsInMaintenance", () => {
  it("collects the monitors of the windows on now", () => {
    const on = { type: "once", startsAt: wednesday, endsAt: wednesday + HOUR } as const;
    const off = { type: "once", startsAt: wednesday + HOUR, endsAt: wednesday + 2 * HOUR } as const;
    const links = [
      { schedule: on, monitorId: "a" },
      { schedule: on, monitorId: "b" },
      { schedule: off, monitorId: "c" },
    ];
    expect([...monitorsInMaintenance(links, wednesday + MINUTE)]).toEqual(["a", "b"]);
  });
});

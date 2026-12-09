import { describe, expect, it } from "vite-plus/test";

import {
  countedToday,
  DAY,
  MAX_ROLLUP_DAYS_PER_RUN,
  pruneBefore,
  rawFrom,
  rollupHorizon,
  rollupWindow,
  unrolledFrom,
  uptime,
} from "./rollup.ts";

// 2026-12-09 00:10 UTC, when the daily cron runs.
const today = Date.UTC(2026, 11, 9);
const now = today + 10 * 60_000;

describe("rollupWindow", () => {
  it("rolls up from the day of the oldest unrolled check up to today", () => {
    expect(rollupWindow(now, today - DAY + 5000)).toEqual({ from: today - DAY, to: today });
    expect(rollupWindow(now, today - 3 * DAY)).toEqual({ from: today - 3 * DAY, to: today });
  });

  it("bounds a backlog to a run's worth of days, oldest first", () => {
    const oldest = today - 80 * DAY;
    expect(rollupWindow(now, oldest)).toEqual({
      from: oldest,
      to: oldest + MAX_ROLLUP_DAYS_PER_RUN * DAY,
    });
  });

  it("never rolls up today", () => {
    expect(rollupWindow(now, today + 60_000)).toBeUndefined();
    expect(rollupWindow(now, null)).toBeUndefined();
  });
});

describe("unrolledFrom", () => {
  it("starts the day after the last rollup", () => {
    expect(unrolledFrom(now, today - 2 * DAY)).toBe(today - DAY);
  });

  it("skips days whose totals would be past their keep", () => {
    expect(unrolledFrom(now, null)).toBe(rollupHorizon(now));
    expect(unrolledFrom(now, today - 500 * DAY)).toBe(rollupHorizon(now));
  });
});

describe("pruneBefore", () => {
  it("deletes checks past retention once they are rolled up", () => {
    expect(pruneBefore(now, 7, today)).toBe(now - 7 * DAY);
  });

  it("keeps checks that are not rolled up yet, however old", () => {
    const rolledUntil = today - 40 * DAY;
    expect(pruneBefore(now, 7, rolledUntil)).toBe(rolledUntil);
  });
});

describe("rawFrom", () => {
  it("reads raw checks only after the last rolled-up day", () => {
    expect(rawFrom(today - 29 * DAY, today - DAY)).toBe(today);
  });

  it("reads raw checks for the missed days when a rollup is late", () => {
    expect(rawFrom(today - 29 * DAY, today - 3 * DAY)).toBe(today - 2 * DAY);
  });

  it("reads only raw checks before the first rollup", () => {
    expect(rawFrom(today - 29 * DAY, null)).toBe(today - 29 * DAY);
    expect(rawFrom(today - 6 * DAY, today - 10 * DAY)).toBe(today - 6 * DAY);
  });
});

describe("uptime", () => {
  const days = [
    { day: today - 2 * DAY, total: 100, up: 50, degraded: 0, maintenance: 0 },
    { day: today - DAY, total: 100, up: 100, degraded: 10, maintenance: 20 },
    { day: today, total: 200, up: 190, degraded: 0, maintenance: 0 },
  ];

  it("weighs every check equally, degraded ones counting as up", () => {
    expect(uptime(days)).toBe(340 / 400);
  });

  it("leaves out checks made during maintenance", () => {
    expect(uptime([{ day: today, total: 0, up: 0, degraded: 0, maintenance: 30 }])).toBeNull();
  });

  it("counts only days from `since`", () => {
    expect(uptime(days, today - DAY)).toBe(290 / 300);
  });

  it("is null without checks", () => {
    expect(uptime([])).toBeNull();
    expect(uptime(days, today + DAY)).toBeNull();
  });
});

describe("countedToday", () => {
  const count = { countedDay: today, dayTotal: 10, dayUp: 9, dayDegraded: 2, dayMaintenance: 3 };

  it("is today's totals while the counts are today's", () => {
    expect(countedToday(count, now)).toEqual({
      day: today,
      total: 10,
      up: 9,
      degraded: 2,
      maintenance: 3,
    });
  });

  it("is a day with only maintenance checks", () => {
    expect(countedToday({ ...count, dayTotal: 0, dayUp: 0, dayDegraded: 0 }, now)).toEqual({
      day: today,
      total: 0,
      up: 0,
      degraded: 0,
      maintenance: 3,
    });
  });

  it("is nothing once the day is over, until the next check starts them over", () => {
    expect(countedToday(count, now + DAY)).toBeUndefined();
    expect(
      countedToday({ ...count, countedDay: 0, dayTotal: 0, dayMaintenance: 0 }, now),
    ).toBeUndefined();
  });
});

import { describe, expect, it } from "vite-plus/test";

import type { Check } from "#/contracts/monitors.ts";

import { dayBar, latencyPercentile } from "./stats.ts";

const check = (latencyMs: number | null): Check => ({
  checkedAt: 0,
  ok: latencyMs !== null,
  degraded: false,
  maintenance: false,
  statusCode: latencyMs === null ? null : 200,
  latencyMs,
  error: latencyMs === null ? "Timed out" : null,
});

describe("latencyPercentile", () => {
  const checks = [40, 10, 30, 20, 50, 60, 70, 80, 90, 100].map(check);

  it("takes the nearest-rank value", () => {
    expect(latencyPercentile(checks, 50)).toBe(50);
    expect(latencyPercentile(checks, 90)).toBe(90);
    expect(latencyPercentile(checks, 99)).toBe(100);
  });

  it("skips checks that measured nothing", () => {
    expect(latencyPercentile([check(null), check(30)], 50)).toBe(30);
    expect(latencyPercentile([check(null)], 50)).toBeNull();
  });
});

describe("dayBar", () => {
  const day = { day: 0, total: 0, up: 0, degraded: 0, maintenance: 0 };

  it("is green with bands for failures and slow checks", () => {
    expect(dayBar({ ...day, total: 100, up: 90, degraded: 10 })).toEqual({
      tone: "up",
      uptime: 0.9,
      failures: 0.1,
      degraded: 0.1,
      maintenance: 0,
    });
  });

  it("is red when nothing passed", () => {
    expect(dayBar({ ...day, total: 10 }).tone).toBe("down");
  });

  it("leaves maintenance out of uptime and shows it as its own band", () => {
    expect(dayBar({ ...day, total: 75, up: 75, maintenance: 25 })).toEqual({
      tone: "up",
      uptime: 1,
      failures: 0,
      degraded: 0,
      maintenance: 0.25,
    });
  });

  it("is all maintenance when every check was made during it", () => {
    expect(dayBar({ ...day, maintenance: 30 })).toMatchObject({
      tone: "maintenance",
      uptime: null,
    });
  });
});

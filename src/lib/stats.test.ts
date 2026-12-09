import { describe, expect, it } from "vite-plus/test";

import type { Check } from "#/contracts/monitors.ts";

import { latencyPercentile } from "./stats.ts";

const check = (latencyMs: number | null): Check => ({
  checkedAt: 0,
  ok: latencyMs !== null,
  degraded: false,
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

import { describe, expect, it } from "vite-plus/test";

import type { ExpiryCheck } from "#/contracts/monitors.ts";

import { expiryStanding } from "./expiry.ts";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 9);
const check = (overrides: Partial<ExpiryCheck>): ExpiryCheck => ({
  kind: "certificate",
  target: "api.example.com:443",
  expiresAt: null,
  detail: null,
  error: null,
  checkedAt: now,
  ...overrides,
});

describe("expiryStanding", () => {
  it("is unchecked until the daily check reads it", () => {
    expect(expiryStanding(check({ checkedAt: null }), now)).toEqual({ state: "unchecked" });
  });

  it("shows the reason, not the last date, when the read failed", () => {
    expect(
      expiryStanding(check({ expiresAt: now + 90 * DAY, error: "TLS 1.3 only" }), now),
    ).toEqual({ state: "failed", reason: "TLS 1.3 only" });
  });

  it("warns from the kind's first alert and marks a past date expired", () => {
    expect(expiryStanding(check({ expiresAt: now + 90 * DAY }), now)).toMatchObject({
      daysLeft: 90,
      tone: "ok",
    });
    expect(expiryStanding(check({ expiresAt: now + 30 * DAY }), now)).toMatchObject({
      daysLeft: 30,
      tone: "ok",
    });
    expect(expiryStanding(check({ expiresAt: now + 14 * DAY }), now)).toMatchObject({
      daysLeft: 14,
      tone: "soon",
    });
    expect(expiryStanding(check({ kind: "domain", expiresAt: now + 30 * DAY }), now)).toMatchObject(
      { tone: "soon" },
    );
    expect(expiryStanding(check({ expiresAt: now - 1 }), now)).toMatchObject({
      daysLeft: -1,
      tone: "expired",
    });
  });
});

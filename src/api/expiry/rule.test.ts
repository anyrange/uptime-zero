import { describe, expect, it } from "vite-plus/test";

import type { HttpConfig, TcpConfig } from "#/contracts/monitors.ts";

import { certificateAddress, expiryAlert, expiryTargets } from "./rule.ts";

const DAY = 86_400_000;
const http = (url: string, checkExpiry = true): HttpConfig => ({
  type: "http",
  url,
  method: "GET",
  timeoutMs: 10_000,
  headers: [],
  body: null,
  assertions: [],
  retries: 0,
  degradedAboveMs: null,
  checkExpiry,
});
const tcp = (host: string): TcpConfig => ({
  type: "tcp",
  host,
  port: 5432,
  timeoutMs: 10_000,
  retries: 0,
  degradedAboveMs: null,
  checkExpiry: true,
});

describe("expiryTargets", () => {
  it("watches an https URL's domain and certificate", () => {
    expect(expiryTargets(http("https://api.acme.dev/health"))).toEqual([
      { kind: "domain", target: "acme.dev" },
      { kind: "certificate", target: "api.acme.dev:443" },
    ]);
    expect(expiryTargets(http("https://api.acme.dev:8443/"))).toContainEqual({
      kind: "certificate",
      target: "api.acme.dev:8443",
    });
  });

  it("watches only the domain of a plain http URL or a TCP host", () => {
    expect(expiryTargets(http("http://acme.dev/"))).toEqual([
      { kind: "domain", target: "acme.dev" },
    ]);
    expect(expiryTargets(tcp("db.acme.co.uk"))).toEqual([{ kind: "domain", target: "acme.co.uk" }]);
  });

  it("has no domain for an address, and nothing when not watching", () => {
    expect(expiryTargets(http("https://1.1.1.1/"))).toEqual([
      { kind: "certificate", target: "1.1.1.1:443" },
    ]);
    expect(expiryTargets(tcp("10.0.0.1"))).toEqual([]);
    expect(expiryTargets(http("https://acme.dev/", false))).toEqual([]);
  });
});

describe("certificateAddress", () => {
  it("splits a target, unbracketing IPv6", () => {
    expect(certificateAddress("api.acme.dev:8443")).toEqual({
      hostname: "api.acme.dev",
      port: 8443,
    });
    expect(certificateAddress("[2606:4700::1111]:443")).toEqual({
      hostname: "2606:4700::1111",
      port: 443,
    });
  });
});

describe("expiryAlert", () => {
  const now = Date.UTC(2026, 11, 9);
  const fresh = { expiresAt: null, alertedDays: null };

  it("stays quiet more than 30 days out", () => {
    expect(expiryAlert("domain", fresh, now + 31 * DAY, now)).toEqual({
      alert: null,
      alertedDays: null,
    });
  });

  it("alerts once per threshold as the date nears", () => {
    const expiresAt = now + 30 * DAY;
    const first = expiryAlert("domain", fresh, expiresAt, now);
    expect(first).toEqual({ alert: 30, alertedDays: 30 });
    const stored = { expiresAt, alertedDays: first.alertedDays };
    expect(expiryAlert("domain", stored, expiresAt, now + DAY)).toEqual({
      alert: null,
      alertedDays: 30,
    });
    expect(expiryAlert("domain", stored, expiresAt, now + 16 * DAY)).toEqual({
      alert: 14,
      alertedDays: 14,
    });
  });

  it("sends one alert for thresholds skipped between reads", () => {
    expect(expiryAlert("domain", fresh, now + 2 * DAY, now)).toEqual({ alert: 3, alertedDays: 3 });
    expect(expiryAlert("domain", { expiresAt: now - DAY, alertedDays: 3 }, now - DAY, now)).toEqual(
      {
        alert: null,
        alertedDays: 3,
      },
    );
  });

  it("starts over when the date moves, as after a renewal", () => {
    const renewed = expiryAlert(
      "domain",
      { expiresAt: now + 2 * DAY, alertedDays: 3 },
      now + 90 * DAY,
      now,
    );
    expect(renewed).toEqual({ alert: null, alertedDays: null });
    expect(
      expiryAlert(
        "domain",
        { expiresAt: now + 90 * DAY, alertedDays: null },
        now + 90 * DAY,
        now + 61 * DAY,
      ),
    ).toEqual({ alert: 30, alertedDays: 30 });
  });

  it("leaves a certificate alone until automatic renewal is overdue", () => {
    expect(expiryAlert("certificate", fresh, now + 20 * DAY, now).alert).toBeNull();
    expect(expiryAlert("certificate", fresh, now + 14 * DAY, now).alert).toBe(14);
    expect(expiryAlert("certificate", fresh, now + 7 * DAY, now).alert).toBe(7);
  });
});

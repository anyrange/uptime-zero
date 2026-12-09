import { describe, expect, it } from "@effect/vitest";

import type { Monitor } from "#/contracts/monitors.ts";

import { parseApiPath } from "./http.ts";
import { monitorView, publicTarget, statusView } from "./views.ts";

const base = {
  id: "m1",
  name: "API",
  intervalMinutes: 1,
  paused: false,
  status: "up",
  lastCheckedAt: Date.UTC(2026, 11, 9),
  lastLatencyMs: 120,
  lastError: null,
  createdAt: 0,
} satisfies Omit<Monitor, "config">;

const http = (overrides: Partial<Monitor> = {}): Monitor => ({
  ...base,
  config: {
    type: "http",
    url: "https://user:pass@api.example.com/health?key=secret#frag",
    method: "POST",
    timeoutMs: 5000,
    headers: [{ name: "Authorization", value: "Bearer secret" }],
    body: '{"secret":true}',
    assertions: [],
    retries: 0,
    degradedAboveMs: null,
    checkExpiry: false,
  },
  ...overrides,
});

describe("read-only views", () => {
  it("leave out a monitor's credentials, headers, body and ping token", () => {
    const view = monitorView(http());
    expect(view).toEqual({
      id: "m1",
      name: "API",
      type: "http",
      target: "https://api.example.com/health",
      intervalMinutes: 1,
      paused: false,
      status: "up",
      lastCheckedAt: "2026-12-09T00:00:00.000Z",
      lastLatencyMs: 120,
      lastError: null,
    });
    const heartbeat = monitorView({
      ...base,
      config: {
        type: "heartbeat",
        graceMinutes: 5,
        pingToken: "secret",
        lastPingAt: null,
        dueAt: 0,
      },
    });
    expect(heartbeat.target).toBeNull();
    expect(JSON.stringify(heartbeat)).not.toContain("secret");
  });

  it("give a TCP monitor's host and port as its target", () => {
    const tcp = monitorView({
      ...base,
      config: {
        type: "tcp",
        host: "db.example.com",
        port: 5432,
        timeoutMs: 5000,
        retries: 0,
        degradedAboveMs: null,
        checkExpiry: true,
      },
    });
    expect(tcp).toMatchObject({ type: "tcp", target: "db.example.com:5432" });
  });

  it("strip the query, fragment and credentials of a URL", () => {
    expect(publicTarget("http://a:b@host:8080/p/q?x=1#y")).toBe("http://host:8080/p/q");
    expect(publicTarget("not a url")).toBe("");
  });

  it("count monitors by state, paused ones apart", () => {
    const view = statusView(
      [
        http({ id: "a", status: "up" }),
        http({ id: "b", status: "down" }),
        http({ id: "c", status: "down", paused: true }),
      ],
      [],
      0,
    );
    expect(view.status).toBe("partial_outage");
    expect(view.monitors).toEqual({
      total: 3,
      paused: 1,
      pending: 0,
      up: 1,
      degraded: 0,
      down: 1,
      maintenance: 0,
    });
  });
});

describe("parseApiPath", () => {
  it("reads the resources and a monitor's id", () => {
    expect(parseApiPath("/api/v1/status")).toEqual({ resource: "status" });
    expect(parseApiPath("/api/v1/monitors/")).toEqual({ resource: "monitors" });
    expect(parseApiPath("/api/v1/monitors/0b6c-41f2")).toEqual({
      resource: "monitor",
      id: "0b6c-41f2",
    });
    expect(parseApiPath("/api/v1/incidents")).toEqual({ resource: "incidents" });
  });

  it("reads nothing from other paths", () => {
    for (const path of ["/api/v1/", "/api/v1/settings", "/api/v1/outages/x", "/api/v2/status"]) {
      expect(parseApiPath(path)).toBeUndefined();
    }
  });
});

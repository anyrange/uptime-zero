import { describe, expect, it } from "vite-plus/test";

import type { Assertion } from "#/contracts/monitors.ts";

import { evaluate, needsBody, textAt } from "./assertions.ts";
import type { ProbeResponse } from "./assertions.ts";

const response = (overrides: Partial<ProbeResponse> = {}): ProbeResponse => ({
  status: 200,
  latencyMs: 100,
  body: null,
  ...overrides,
});

const judge = (assertions: ReadonlyArray<Assertion>, res: ProbeResponse, degradedAboveMs = null) =>
  evaluate({ assertions, degradedAboveMs }, res);

const jsonRule = (path: string, value: string): Assertion => ({ type: "json", path, value });

describe("evaluate", () => {
  it("passes 2xx and 3xx when no status rule is given", () => {
    expect(judge([], response({ status: 204 }))).toEqual({ outcome: "up", error: null });
    expect(judge([], response({ status: 302 })).outcome).toBe("up");
    expect(judge([], response({ status: 503 }))).toEqual({ outcome: "down", error: "HTTP 503" });
  });

  it("replaces the default with a status rule", () => {
    const rule: Assertion = { type: "status", min: 401, max: 401 };
    expect(judge([rule], response({ status: 401 })).outcome).toBe("up");
    expect(judge([rule], response({ status: 200 })).error).toBe("HTTP 200");
  });

  it("checks that the body contains or lacks a keyword", () => {
    const contains: Assertion = { type: "body", operator: "contains", value: '"ok"' };
    const lacks: Assertion = { type: "body", operator: "not-contains", value: "maintenance" };
    expect(judge([contains, lacks], response({ body: '{"status":"ok"}' })).outcome).toBe("up");
    expect(judge([contains], response({ body: "down" })).error).toBe(
      'Body does not contain ""ok""',
    );
    expect(judge([lacks], response({ body: "in maintenance" })).error).toBe(
      'Body contains "maintenance"',
    );
  });

  it("compares a JSON value by its text", () => {
    const body = JSON.stringify({ data: { status: "ok", healthy: true, items: [{ id: 7 }] } });
    expect(judge([jsonRule("data.status", "ok")], response({ body })).outcome).toBe("up");
    expect(judge([jsonRule("data.healthy", "true")], response({ body })).outcome).toBe("up");
    expect(judge([jsonRule("data.items.0.id", "7")], response({ body })).outcome).toBe("up");
    expect(judge([jsonRule("data.status", "down")], response({ body })).error).toBe(
      "data.status does not equal down",
    );
    expect(judge([jsonRule("data.missing", "null")], response({ body })).outcome).toBe("down");
    expect(judge([jsonRule("data", "x")], response({ body: "<html>" })).error).toBe(
      "Body is not JSON",
    );
  });

  it("fails a response slower than the latency rule", () => {
    const rule: Assertion = { type: "latency", belowMs: 500 };
    expect(judge([rule], response({ latencyMs: 499 })).outcome).toBe("up");
    expect(judge([rule], response({ latencyMs: 500 })).error).toBe("Took 500 ms, limit 500 ms");
  });

  it("marks a passing but slow response degraded, never a failing one", () => {
    expect(
      evaluate({ assertions: [], degradedAboveMs: 300 }, response({ latencyMs: 301 })),
    ).toEqual({ outcome: "degraded", error: null });
    expect(
      evaluate({ assertions: [], degradedAboveMs: 300 }, response({ latencyMs: 300 })),
    ).toEqual({ outcome: "up", error: null });
    expect(
      evaluate({ assertions: [], degradedAboveMs: 300 }, response({ status: 500, latencyMs: 900 }))
        .outcome,
    ).toBe("down");
  });
});

describe("needsBody", () => {
  it("reads the body only for body and JSON rules", () => {
    expect(
      needsBody([
        { type: "status", min: 200, max: 299 },
        { type: "latency", belowMs: 1 },
      ]),
    ).toBe(false);
    expect(needsBody([{ type: "json", path: "a", value: "b" }])).toBe(true);
  });
});

describe("textAt", () => {
  it("walks objects and array indexes, and stops at anything else", () => {
    const json = { a: [{ b: null }], c: "x" };
    expect(textAt(json, "a.0.b")).toBe("null");
    expect(textAt(json, "c")).toBe("x");
    expect(textAt(json, "c.length")).toBeUndefined();
    expect(textAt(json, "a.1")).toBeUndefined();
    expect(textAt(json, "toString")).toBeUndefined();
  });
});

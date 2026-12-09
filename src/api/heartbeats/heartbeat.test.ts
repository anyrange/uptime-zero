import { describe, expect, it } from "vite-plus/test";

import { isLate, makePingToken, nextMissAt, parsePingPath, pingDueAt } from "./heartbeat.ts";

const MINUTE = 60_000;
const hourly = { intervalMinutes: 60, graceMinutes: 5 };

describe("pingDueAt and isLate", () => {
  it("allows a whole interval plus the grace after a ping", () => {
    const pingedAt = Date.UTC(2026, 11, 9, 2, 0, 30);
    const dueAt = pingDueAt(pingedAt, hourly);
    expect(dueAt).toBe(pingedAt + 65 * MINUTE);
    expect(isLate(dueAt - 1, dueAt)).toBe(false);
    expect(isLate(dueAt, dueAt)).toBe(false);
    expect(isLate(dueAt + 1, dueAt)).toBe(true);
  });

  it("records the next missed check one interval later", () => {
    expect(nextMissAt(0, 60)).toBe(60 * MINUTE);
  });
});

describe("parsePingPath", () => {
  const token = makePingToken();

  it("makes 22-character URL-safe tokens", () => {
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(makePingToken()).not.toBe(token);
  });

  it("reads a ping and a failure", () => {
    expect(parsePingPath(`/ping/${token}`)).toEqual({ token, outcome: "up" });
    expect(parsePingPath(`/ping/${token}/`)).toEqual({ token, outcome: "up" });
    expect(parsePingPath(`/ping/${token}/fail`)).toEqual({ token, outcome: "down" });
  });

  it("rejects other paths before any lookup", () => {
    for (const path of [
      "/ping",
      "/ping/",
      "/ping/short",
      `/ping/${token}x`,
      `/ping/${token}/start`,
      `/ping/${token}/fail/more`,
      `/pong/${token}`,
      `/ping/${token.slice(0, 21)}!`,
    ]) {
      expect(parsePingPath(path)).toBeUndefined();
    }
  });
});

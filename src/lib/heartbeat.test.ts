import { describe, expect, it } from "vite-plus/test";

import { cronSchedule, pingSnippets } from "./heartbeat.ts";

describe("cronSchedule", () => {
  it("writes the exact schedule cron has for an interval", () => {
    expect(cronSchedule(1)).toBe("* * * * *");
    expect(cronSchedule(15)).toBe("*/15 * * * *");
    expect(cronSchedule(60)).toBe("0 * * * *");
    expect(cronSchedule(360)).toBe("0 */6 * * *");
    expect(cronSchedule(1440)).toBe("0 0 * * *");
  });

  it("has none when the interval does not divide the hour or the day", () => {
    expect(cronSchedule(7)).toBeUndefined();
    expect(cronSchedule(90)).toBeUndefined();
    expect(cronSchedule(300)).toBeUndefined();
  });
});

const kinds = (interval: number) =>
  pingSnippets("https://u.example/ping/t", interval).map((snippet) => snippet.kind);

describe("pingSnippets", () => {
  it("leaves out cron when it cannot run on the interval", () => {
    expect(kinds(5)).toEqual(["cron", "curl", "github"]);
    expect(kinds(7)).toEqual(["curl", "github"]);
  });
});

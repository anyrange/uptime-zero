import { expect, it } from "vite-plus/test";

import { details } from "./message.ts";
import { domainExpired, down, expiring, monitor, up } from "./providers/fixtures.ts";

// Slack, Pushover and Gotify refuse an empty body, and a refused alert is dropped for good.
it("says something in every alert, also for a monitor without a URL", () => {
  const withoutUrl = { ...monitor, url: null };
  expect(details({ ...up, monitor: withoutUrl })).toBe("Checks are passing again");
  expect(details(up)).toBe("Checks are passing again\nhttps://api.example.com");
  for (const event of [
    { ...down, monitor: withoutUrl },
    expiring,
    domainExpired,
    { kind: "test", channelName: "Ops", at: 0 } as const,
  ]) {
    expect(details(event)).not.toBe("");
  }
});

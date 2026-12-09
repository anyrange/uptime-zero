import { describe, expect, it } from "vite-plus/test";

import { isSameOrigin } from "./origin.ts";

const host = "status.example.com";

describe("isSameOrigin", () => {
  it("trusts Sec-Fetch-Site when the browser sends it", () => {
    expect(isSameOrigin({ host, "sec-fetch-site": "same-origin" })).toBe(true);
    expect(isSameOrigin({ host, "sec-fetch-site": "cross-site" })).toBe(false);
    expect(isSameOrigin({ host, "sec-fetch-site": "same-site" })).toBe(false);
  });

  it("checks Origin against the host without Sec-Fetch-Site", () => {
    expect(isSameOrigin({ host, origin: `https://${host}` })).toBe(true);
    expect(isSameOrigin({ host, origin: "https://evil.example" })).toBe(false);
    expect(isSameOrigin({ host, origin: "null" })).toBe(false);
  });

  it("admits a client that sends neither", () => {
    expect(isSameOrigin({ host })).toBe(true);
  });
});

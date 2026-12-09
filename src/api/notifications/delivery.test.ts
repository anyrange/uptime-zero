import { describe, expect, it } from "@effect/vitest";

import { refusal } from "./delivery.ts";

describe("refusal", () => {
  it("rejects for good what the provider will never accept", () => {
    for (const status of [400, 401, 403, 404, 410]) {
      expect(refusal(status, "")._tag).toBe("DeliveryRejected");
    }
  });

  it("retries timeouts, rate limits and server errors", () => {
    for (const status of [408, 429, 500, 502, 503]) {
      expect(refusal(status, "")._tag).toBe("DeliveryUnavailable");
    }
  });

  it("keeps the start of the provider's explanation", () => {
    expect(refusal(400, `{"ok":false,"description":"chat not found"}`).reason).toBe(
      `HTTP 400 {"ok":false,"description":"chat not found"}`,
    );
    expect(refusal(503, "x".repeat(500)).reason).toHaveLength("HTTP 503 ".length + 200);
  });
});

import { describe, expect, it } from "@effect/vitest";

import { down, jsonBody } from "./fixtures.ts";
import { buildRequest } from "./resend.ts";

describe("resend", () => {
  it("emails with the status as the subject", () => {
    const request = buildRequest(
      { provider: "resend", apiKey: "re_1", from: "Up <a@example.com>", to: "ops@example.com" },
      down,
    );
    expect(request.headers).toMatchObject({ authorization: "Bearer re_1" });
    expect(jsonBody(request)).toEqual({
      from: "Up <a@example.com>",
      to: ["ops@example.com"],
      subject: "API is down",
      text: "HTTP 503\nhttps://api.example.com\n\n2026-12-08T12:00:00.000Z",
    });
  });
});

import { describe, expect, it } from "@effect/vitest";

import { down, expiring, jsonBody } from "./fixtures.ts";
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

  it("emails the expiry as the subject", () => {
    expect(
      jsonBody(
        buildRequest(
          { provider: "resend", apiKey: "k", from: "a@example.com", to: "b@example.com" },
          expiring,
        ),
      ),
    ).toMatchObject({ subject: "Certificate for api.example.com:443 expires in 13 days" });
  });
});

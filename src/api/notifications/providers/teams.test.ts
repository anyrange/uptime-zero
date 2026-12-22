import { describe, expect, it } from "@effect/vitest";

import { expiring, jsonBody, up } from "./fixtures.ts";
import { buildRequest } from "./teams.ts";

describe("teams", () => {
  it("wraps the alert in an Adaptive Card message", () => {
    const request = buildRequest({ provider: "teams", webhookUrl: "https://example.com/wf" }, up);
    expect(jsonBody(request)).toMatchObject({
      type: "message",
      attachments: [
        {
          contentType: "application/vnd.microsoft.card.adaptive",
          content: {
            type: "AdaptiveCard",
            body: [
              { type: "TextBlock", text: "API is back up", color: "Good" },
              { type: "TextBlock", text: "Checks are passing again" },
              { type: "TextBlock", text: "https://api.example.com" },
            ],
          },
        },
      ],
    });
  });

  it("marks an expiry alert as a warning", () => {
    const teams = JSON.stringify(
      jsonBody(
        buildRequest({ provider: "teams", webhookUrl: "https://example.com/teams" }, expiring),
      ),
    );
    expect(teams).toContain('"color":"Warning"');
  });
});

import { describe, expect, it } from "@effect/vitest";

import { jsonBody, up } from "./fixtures.ts";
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
              { type: "TextBlock", text: "https://api.example.com" },
            ],
          },
        },
      ],
    });
  });
});

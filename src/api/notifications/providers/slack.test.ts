import { describe, expect, it } from "@effect/vitest";

import { down, expiring, jsonBody, monitor } from "./fixtures.ts";
import { buildRequest } from "./slack.ts";

describe("slack", () => {
  it("colours the attachment by status and escapes mrkdwn", () => {
    const request = buildRequest(
      { provider: "slack", webhookUrl: "https://hooks.slack.com/services/T/B/x" },
      { ...down, monitor: { ...monitor, name: "A&B <api>" } },
    );
    expect(request.url).toBe("https://hooks.slack.com/services/T/B/x");
    expect(jsonBody(request)).toMatchObject({
      text: "🔴 A&amp;B &lt;api&gt; is down",
      attachments: [
        {
          color: "#ef4444",
          blocks: [
            {
              type: "section",
              text: { type: "mrkdwn", text: "HTTP 503\nhttps://api.example.com" },
            },
            {},
          ],
        },
      ],
    });
  });

  it("colours an expiry alert amber", () => {
    expect(
      jsonBody(
        buildRequest(
          { provider: "slack", webhookUrl: "https://hooks.slack.com/services/T/B/x" },
          expiring,
        ),
      ),
    ).toMatchObject({ attachments: [{ color: "#f59e0b" }] });
  });
});

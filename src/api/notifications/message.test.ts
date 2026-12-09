import { describe, expect, it } from "@effect/vitest";

import { buildRequest } from "./message.ts";
import type { AlertEvent } from "./message.ts";

const monitor = { id: "m1", name: "API", url: "https://api.example.com" };
const down: AlertEvent = {
  kind: "status",
  monitor,
  status: "down",
  at: Date.UTC(2026, 11, 8, 12),
  cause: "HTTP 503",
};
const up: AlertEvent = { ...down, status: "up", cause: null };

describe("buildRequest", () => {
  it("posts a Telegram message to the bot's chat, with the cause", () => {
    const request = buildRequest({ provider: "telegram", botToken: "123:abc", chatId: "42" }, down);
    expect(request.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(request.body).toMatchObject({
      chat_id: "42",
      text: "🔴 API is down\nHTTP 503\nhttps://api.example.com",
    });
  });

  it("leaves the URL out for a heartbeat, which has none", () => {
    const request = buildRequest(
      { provider: "telegram", botToken: "123:abc", chatId: "42" },
      { ...down, monitor: { ...monitor, url: null }, cause: "No ping within 65 min" },
    );
    expect(request.body).toMatchObject({ text: "🔴 API is down\nNo ping within 65 min" });
  });

  it("sends a webhook stable JSON and its custom headers", () => {
    const request = buildRequest(
      {
        provider: "webhook",
        url: "https://hooks.example.com/in",
        headers: [{ name: "Authorization", value: "Bearer t" }],
      },
      up,
    );
    expect(request.headers).toEqual({ Authorization: "Bearer t" });
    expect(request.body).toEqual({
      event: "monitor.up",
      monitor,
      status: "up",
      cause: null,
      at: "2026-12-08T12:00:00.000Z",
    });
  });

  it("colours a Slack attachment by status and escapes mrkdwn", () => {
    const request = buildRequest(
      { provider: "slack", webhookUrl: "https://hooks.slack.com/services/T/B/x" },
      { ...down, monitor: { ...monitor, name: "A&B <api>" } },
    );
    expect(request.url).toBe("https://hooks.slack.com/services/T/B/x");
    expect(request.body).toMatchObject({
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

  it("wraps a Teams alert in an Adaptive Card message", () => {
    const request = buildRequest({ provider: "teams", webhookUrl: "https://example.com/wf" }, up);
    expect(request.body).toMatchObject({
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

  it("posts Google Chat a text message", () => {
    const request = buildRequest(
      { provider: "google-chat", webhookUrl: "https://chat.googleapis.com/v1/spaces/S/messages" },
      down,
    );
    expect(request.body).toEqual({
      text: "🔴 *API is down*\nHTTP 503\nhttps://api.example.com",
    });
  });

  it("publishes to ntfy.sh by default, at high priority when down", () => {
    const request = buildRequest({ provider: "ntfy", topic: "ops-alerts" }, down);
    expect(request.url).toBe("https://ntfy.sh/");
    expect(request.headers).toEqual({});
    expect(request.body).toMatchObject({
      topic: "ops-alerts",
      title: "API is down",
      priority: 4,
      tags: ["rotating_light"],
      click: "https://api.example.com",
    });
  });

  it("publishes to a self-hosted ntfy server with its token", () => {
    const request = buildRequest(
      { provider: "ntfy", serverUrl: "https://ntfy.example.com/", topic: "ops", token: "tk_1" },
      up,
    );
    expect(request.url).toBe("https://ntfy.example.com/");
    expect(request.headers).toEqual({ authorization: "Bearer tk_1" });
    expect(request.body).toMatchObject({ priority: 3, tags: ["white_check_mark"] });
  });

  it("sends Pushover a high-priority message that links the monitor", () => {
    const request = buildRequest({ provider: "pushover", appToken: "a", userKey: "u" }, down);
    expect(request.url).toBe("https://api.pushover.net/1/messages.json");
    expect(request.body).toMatchObject({
      token: "a",
      user: "u",
      title: "API is down",
      priority: 1,
      url: "https://api.example.com",
    });
  });

  it("sends Gotify the app token as a header, not in the URL", () => {
    const request = buildRequest(
      { provider: "gotify", serverUrl: "https://push.example.com/gotify/", appToken: "A1" },
      down,
    );
    expect(request.url).toBe("https://push.example.com/gotify/message");
    expect(request.headers).toEqual({ "x-gotify-key": "A1" });
    expect(request.body).toMatchObject({ title: "API is down", priority: 8 });
  });

  it("emails through Resend with the status as the subject", () => {
    const request = buildRequest(
      { provider: "resend", apiKey: "re_1", from: "Up <a@example.com>", to: "ops@example.com" },
      down,
    );
    expect(request.headers).toEqual({ authorization: "Bearer re_1" });
    expect(request.body).toEqual({
      from: "Up <a@example.com>",
      to: ["ops@example.com"],
      subject: "API is down",
      text: "HTTP 503\nhttps://api.example.com\n\n2026-12-08T12:00:00.000Z",
    });
  });
});

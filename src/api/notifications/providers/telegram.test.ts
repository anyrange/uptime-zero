import { describe, expect, it } from "@effect/vitest";

import { down, jsonBody } from "./fixtures.ts";
import { buildRequest } from "./telegram.ts";

describe("telegram", () => {
  it("posts a message to the bot's chat, with the cause", () => {
    const request = buildRequest({ provider: "telegram", botToken: "123:abc", chatId: "42" }, down);
    expect(request.url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(jsonBody(request)).toMatchObject({
      chat_id: "42",
      text: "🔴 API is down\nHTTP 503\nhttps://api.example.com",
    });
  });
});

import { describe, expect, it } from "@effect/vitest";

import { buildRequest } from "./providers.ts";
import { down } from "./providers/fixtures.ts";

describe("buildRequest", () => {
  it("hands each channel to its provider's module", () => {
    expect(buildRequest({ provider: "telegram", botToken: "1:a", chatId: "42" }, down).url).toBe(
      "https://api.telegram.org/bot1:a/sendMessage",
    );
    expect(buildRequest({ provider: "pushover", appToken: "a", userKey: "u" }, down).url).toBe(
      "https://api.pushover.net/1/messages.json",
    );
  });
});

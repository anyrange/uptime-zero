import { describe, expect, it } from "@effect/vitest";

import { apiUrl, mcpClientConfig, mcpUrl } from "./api-access.ts";

describe("API access", () => {
  it("builds the endpoints from the site's origin", () => {
    expect(apiUrl("https://uptime.example.com")).toBe("https://uptime.example.com/api/v1/");
    expect(mcpUrl("https://uptime.example.com")).toBe("https://uptime.example.com/mcp");
  });

  it("writes an MCP client entry with the token as a bearer header", () => {
    expect(JSON.parse(mcpClientConfig("https://uptime.example.com", "uz_token"))).toEqual({
      mcpServers: {
        "uptime-zero": {
          type: "http",
          url: "https://uptime.example.com/mcp",
          headers: { Authorization: "Bearer uz_token" },
        },
      },
    });
  });
});

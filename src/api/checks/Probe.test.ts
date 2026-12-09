import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import { describe, expect, it } from "vite-plus/test";

import { requestFailure } from "./Probe.ts";

const request = HttpClientRequest.get("https://example.com/health?token=secret");

describe("requestFailure", () => {
  it("names the failure without the URL", () => {
    const error = new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({
        request,
        cause: new TypeError("Fetch API cannot load: https://example.com/health?token=secret"),
      }),
    });
    expect(error.message).toContain("token");
    expect(requestFailure(error)).toBe("Could not connect to the server");
  });

  it("keeps Effect's own description", () => {
    const error = new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({ request, description: "No route" }),
    });
    expect(requestFailure(error)).toBe("No route");
  });

  it("does not repeat an unknown error's message", () => {
    expect(requestFailure(new Error("GET https://example.com/?token=secret"))).toBe(
      "Request failed",
    );
  });
});

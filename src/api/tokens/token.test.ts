import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import {
  bearerToken,
  hashToken,
  isStale,
  LAST_USED_RESOLUTION_MS,
  makeToken,
  tokenPrefix,
} from "./token.ts";

describe("API tokens", () => {
  it("makes distinct tokens that a bearer header carries", () => {
    const token = makeToken();
    expect(token).toMatch(/^uz_[A-Za-z0-9_-]{43}$/);
    expect(makeToken()).not.toBe(token);
    expect(bearerToken(`Bearer ${token}`)).toBe(token);
    expect(bearerToken(`bearer  ${token} `)).toBe(token);
  });

  it("reads no token from anything else", () => {
    const token = makeToken();
    for (const header of [
      undefined,
      "",
      token,
      `Basic ${token}`,
      `Bearer ${token}x`,
      `Bearer ${token.slice(0, -1)}`,
      "Bearer uz_not-a-token",
      `Bearer ${token} extra`,
    ]) {
      expect(bearerToken(header)).toBeUndefined();
    }
  });

  it("shows only the first characters", () => {
    const token = makeToken();
    expect(tokenPrefix(token)).toBe(token.slice(0, 9));
  });

  it.effect("hashes to stable hex SHA-256", () =>
    Effect.gen(function* () {
      expect(yield* hashToken("abc")).toBe(
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      );
    }),
  );

  it("records a use at most once per resolution", () => {
    expect(isStale(null, 0)).toBe(true);
    expect(isStale(1000, 1000 + LAST_USED_RESOLUTION_MS - 1)).toBe(false);
    expect(isStale(1000, 1000 + LAST_USED_RESOLUTION_MS)).toBe(true);
  });
});

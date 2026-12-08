import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import * as TestClock from "effect/testing/TestClock";

import * as Session from "./Session.ts";

const make = (secret = "a-secret-of-some-length") =>
  Session.make({ secret: Redacted.make(secret), password: Redacted.make("hunter2") });

describe("Session", () => {
  it.effect("accepts only the configured password", () =>
    Effect.gen(function* () {
      const session = yield* make();
      expect(yield* session.checkPassword("hunter2")).toBe(true);
      expect(yield* session.checkPassword("hunter3")).toBe(false);
      expect(yield* session.checkPassword("")).toBe(false);
    }),
  );

  it.effect("verifies the tokens it issues", () =>
    Effect.gen(function* () {
      const session = yield* make();
      expect(yield* session.verify(yield* session.issue)).toBe(true);
    }),
  );

  it.effect("rejects tampered, foreign and malformed tokens", () =>
    Effect.gen(function* () {
      const session = yield* make();
      const token = yield* session.issue;
      const [version, expiresAt, signature] = token.split(".");
      expect(yield* session.verify(`${version}.${Number(expiresAt) + 1}.${signature}`)).toBe(false);
      expect(yield* session.verify(yield* (yield* make("another-secret")).issue)).toBe(false);
      expect(yield* session.verify("v1.1.not base64!")).toBe(false);
      expect(yield* session.verify("")).toBe(false);
    }),
  );

  it.effect("rejects tokens once they expire", () =>
    Effect.gen(function* () {
      const session = yield* make();
      const token = yield* session.issue;
      yield* TestClock.adjust(`${Session.SESSION_TTL_SECONDS + 1} seconds`);
      expect(yield* session.verify(token)).toBe(false);
    }),
  );
});

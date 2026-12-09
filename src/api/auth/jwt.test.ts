import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { toBase64Url } from "./base64url.ts";
import * as Jwt from "./jwt.ts";
import type { Jwk } from "./jwt.ts";

const AUD = "4714c1358e65fe4b408ad6d432a5f878f08194bdb4752441fd56faefa9b2b6f2";
const ISSUER = "https://acme.cloudflareaccess.com";
const NOW = Date.UTC(2026, 11, 9, 12);
const seconds = (ms: number) => Math.floor(ms / 1000);

/** A key pair like the team's, published as Access publishes it. */
const makeKey = (kid: string) =>
  Effect.promise(async () => {
    const pair = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    );
    const { n, e } = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const jwk: Jwk = { kid, kty: "RSA", n: n ?? "", e: e ?? "" };
    return { privateKey: pair.privateKey, jwk };
  });

const encode = (value: unknown) => toBase64Url(new TextEncoder().encode(JSON.stringify(value)));

const validClaims = {
  aud: [AUD],
  iss: ISSUER,
  exp: seconds(NOW) + 3600,
  nbf: seconds(NOW) - 10,
  iat: seconds(NOW) - 10,
  email: "admin@acme.dev",
  type: "app",
};

interface TestHeader {
  readonly alg: string;
  readonly kid: string;
  readonly typ?: string;
}

const sign = (
  privateKey: CryptoKey,
  claims: typeof validClaims,
  header: TestHeader = { alg: "RS256", kid: "key-1", typ: "JWT" },
) =>
  Effect.promise(async () => {
    const input = `${encode(header)}.${encode(claims)}`;
    const signature = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      privateKey,
      new TextEncoder().encode(input),
    );
    return `${input}.${toBase64Url(signature)}`;
  });

describe("jwt.verify", () => {
  it.effect("accepts a token the team's key signed for this application", () =>
    Effect.gen(function* () {
      const { privateKey, jwk } = yield* makeKey("key-1");
      const token = yield* sign(privateKey, validClaims);
      const verdict = yield* Jwt.verify(token, {
        keys: [jwk],
        audience: AUD,
        issuer: ISSUER,
        now: NOW,
      });
      expect(verdict).toMatchObject({ valid: true, claims: { email: "admin@acme.dev" } });
    }),
  );

  it.effect("rejects another key's signature and a tampered payload", () =>
    Effect.gen(function* () {
      const { jwk } = yield* makeKey("key-1");
      const other = yield* makeKey("key-1");
      const expected = { keys: [jwk], audience: AUD, issuer: ISSUER, now: NOW };
      const forged = yield* sign(other.privateKey, validClaims);
      expect(yield* Jwt.verify(forged, expected)).toEqual({ valid: false, reason: "signature" });

      const own = yield* makeKey("key-1");
      const token = yield* sign(own.privateKey, validClaims);
      const [header, , signature] = token.split(".");
      const tampered = `${header}.${encode({ ...validClaims, email: "eve@evil.dev" })}.${signature}`;
      expect(yield* Jwt.verify(tampered, { ...expected, keys: [own.jwk] })).toEqual({
        valid: false,
        reason: "signature",
      });
    }),
  );

  it.effect("names an unknown key so the caller can refetch the keys", () =>
    Effect.gen(function* () {
      const { privateKey, jwk } = yield* makeKey("key-1");
      const token = yield* sign(privateKey, validClaims, { alg: "RS256", kid: "key-2" });
      expect(
        yield* Jwt.verify(token, { keys: [jwk], audience: AUD, issuer: ISSUER, now: NOW }),
      ).toEqual({ valid: false, reason: "unknown-key" });
    }),
  );

  it.effect("never takes the algorithm from the token", () =>
    Effect.gen(function* () {
      const { privateKey, jwk } = yield* makeKey("key-1");
      const expected = { keys: [jwk], audience: AUD, issuer: ISSUER, now: NOW };
      const none = `${encode({ alg: "none", kid: "key-1" })}.${encode(validClaims)}.`;
      expect(yield* Jwt.verify(none, expected)).toEqual({ valid: false, reason: "algorithm" });
      const hs = yield* sign(privateKey, validClaims, { alg: "HS256", kid: "key-1" });
      expect(yield* Jwt.verify(hs, expected)).toEqual({ valid: false, reason: "algorithm" });
    }),
  );

  it.effect("rejects malformed tokens", () =>
    Effect.gen(function* () {
      const { jwk } = yield* makeKey("key-1");
      const expected = { keys: [jwk], audience: AUD, issuer: ISSUER, now: NOW };
      for (const token of ["", "a.b", "a.b.c.d", "!!.??.--", `${encode({ alg: "RS256" })}.e30.`]) {
        expect(yield* Jwt.verify(token, expected)).toEqual({ valid: false, reason: "malformed" });
      }
    }),
  );
});

describe("jwt.checkClaims", () => {
  const expected = { audience: AUD, issuer: ISSUER, now: NOW };
  const claims = { aud: AUD, iss: ISSUER, exp: seconds(NOW) + 60 };

  it("accepts the audience as a string or in a list", () => {
    expect(Jwt.checkClaims(claims, expected).valid).toBe(true);
    expect(Jwt.checkClaims({ ...claims, aud: ["other", AUD] }, expected).valid).toBe(true);
  });

  it("rejects another application, another team, and expired or future tokens", () => {
    expect(Jwt.checkClaims({ ...claims, aud: ["other"] }, expected)).toEqual({
      valid: false,
      reason: "audience",
    });
    expect(
      Jwt.checkClaims({ ...claims, iss: "https://evil.cloudflareaccess.com" }, expected),
    ).toEqual({ valid: false, reason: "issuer" });
    const expiredAt = seconds(NOW) - Jwt.CLOCK_LEEWAY_SECONDS;
    expect(Jwt.checkClaims({ ...claims, exp: expiredAt }, expected)).toEqual({
      valid: false,
      reason: "expired",
    });
    expect(Jwt.checkClaims({ ...claims, exp: expiredAt + 1 }, expected).valid).toBe(true);
    const notBefore = seconds(NOW) + Jwt.CLOCK_LEEWAY_SECONDS + 1;
    expect(Jwt.checkClaims({ ...claims, nbf: notBefore }, expected)).toEqual({
      valid: false,
      reason: "not-yet-valid",
    });
  });
});

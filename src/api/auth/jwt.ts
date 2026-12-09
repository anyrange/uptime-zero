// Verifying the JWTs Cloudflare Access puts on the requests it lets in (`Cf-Access-Jwt-Assertion`,
// and the `CF_Authorization` cookie). Pure, WebCrypto only: RS256 against the team's published
// keys, then the claims. Anything unexpected is a rejection, never an error, so a bad token or a
// wrong configuration can only fail to sign someone in.
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { fromBase64Url } from "./base64url.ts";

/** One of the team's public keys, as `https://<team>/cdn-cgi/access/certs` lists it. */
export const Jwk = Schema.Struct({
  kid: Schema.String,
  kty: Schema.String,
  n: Schema.String,
  e: Schema.String,
});
export type Jwk = typeof Jwk.Type;

export const JwkSet = Schema.Struct({ keys: Schema.Array(Jwk) });

const Header = Schema.Struct({ alg: Schema.String, kid: Schema.String });

const Claims = Schema.Struct({
  aud: Schema.Union([Schema.String, Schema.Array(Schema.String)]),
  iss: Schema.String,
  /** Seconds since the epoch, as every JWT time. */
  exp: Schema.Number,
  nbf: Schema.optional(Schema.Number),
  email: Schema.optional(Schema.String),
});
export type Claims = typeof Claims.Type;

/** How far the clocks of Cloudflare's edge and this Worker may disagree. */
export const CLOCK_LEEWAY_SECONDS = 60;

export type Rejection =
  | "malformed"
  | "algorithm"
  /** No key has the token's `kid`: the keys may have rotated since they were fetched. */
  | "unknown-key"
  | "signature"
  | "audience"
  | "issuer"
  | "expired"
  | "not-yet-valid";

export type Verdict =
  | { readonly valid: true; readonly claims: Claims }
  | { readonly valid: false; readonly reason: Rejection };

export interface Expected {
  readonly keys: ReadonlyArray<Jwk>;
  readonly audience: string;
  readonly issuer: string;
  /** Epoch milliseconds. */
  readonly now: number;
}

const reject = (reason: Rejection): Verdict => ({ valid: false, reason });

const decoder = new TextDecoder();

const decodeJson = <A>(schema: Schema.Codec<A>, segment: string): Option.Option<A> => {
  const bytes = fromBase64Url(segment);
  if (bytes === undefined) {
    return Option.none();
  }
  try {
    return Schema.decodeUnknownOption(schema)(JSON.parse(decoder.decode(bytes)));
  } catch {
    return Option.none();
  }
};

/** Whether `token` is a JWT this team's application issued, still valid at `expected.now`. */
export const verify = Effect.fn("jwt.verify")(function* (token: string, expected: Expected) {
  const [headerPart, payloadPart, signaturePart, ...rest] = token.split(".");
  if (
    headerPart === undefined ||
    payloadPart === undefined ||
    signaturePart === undefined ||
    rest.length > 0
  ) {
    return reject("malformed");
  }
  const header = decodeJson(Header, headerPart);
  const claims = decodeJson(Claims, payloadPart);
  const signature = fromBase64Url(signaturePart);
  if (Option.isNone(header) || Option.isNone(claims) || signature === undefined) {
    return reject("malformed");
  }
  // The algorithm is fixed, never taken from the token: no "none", no HMAC with the public key.
  if (header.value.alg !== "RS256") {
    return reject("algorithm");
  }
  const jwk = expected.keys.find((key) => key.kid === header.value.kid && key.kty === "RSA");
  if (jwk === undefined) {
    return reject("unknown-key");
  }
  const signed = yield* Effect.tryPromise(async () => {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "RSA", n: jwk.n, e: jwk.e },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      signature,
      new TextEncoder().encode(`${headerPart}.${payloadPart}`),
    );
  }).pipe(Effect.orElseSucceed(() => false));
  if (!signed) {
    return reject("signature");
  }
  return checkClaims(claims.value, expected);
});

/** The claims of a token whose signature checked out. */
export function checkClaims(claims: Claims, expected: Omit<Expected, "keys">): Verdict {
  const audiences = typeof claims.aud === "string" ? [claims.aud] : claims.aud;
  if (!audiences.includes(expected.audience)) {
    return reject("audience");
  }
  if (claims.iss !== expected.issuer) {
    return reject("issuer");
  }
  const now = expected.now / 1000;
  if (claims.exp + CLOCK_LEEWAY_SECONDS <= now) {
    return reject("expired");
  }
  if (claims.nbf !== undefined && claims.nbf - CLOCK_LEEWAY_SECONDS > now) {
    return reject("not-yet-valid");
  }
  return { valid: true, claims };
}

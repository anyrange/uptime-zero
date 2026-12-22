// The one account's sign-in. The password is `ADMIN_PASSWORD`; a session is a cookie holding its
// expiry signed with HMAC-SHA-256, so nothing is stored. The signing key is derived from
// `SessionSecret` and the password, so changing either signs every browser out; signing out clears
// the cookie.
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";

import { fromBase64Url, toBase64Url } from "./base64url.ts";

export const COOKIE = "uz_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const VERSION = "v1";

export interface SessionSecrets {
  readonly secret: Redacted.Redacted<string>;
  readonly password: Redacted.Redacted<string>;
}

export class Session extends Context.Service<
  Session,
  {
    /** A token for a new session, to set as the cookie. */
    readonly issue: Effect.Effect<string>;
    readonly verify: (token: string) => Effect.Effect<boolean>;
    readonly checkPassword: (candidate: string) => Effect.Effect<boolean>;
  }
>()("uptime-zero/auth/Session") {}

const encoder = new TextEncoder();

const hmac = (secret: BufferSource) =>
  Effect.promise(() =>
    crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, [
      "sign",
      "verify",
    ]),
  ).pipe(
    Effect.map((key) => ({
      sign: (data: string) =>
        Effect.promise(() => crypto.subtle.sign("HMAC", key, encoder.encode(data))),
      // `verify` compares in constant time, so a wrong guess learns nothing from the timing.
      verify: (signature: Uint8Array<ArrayBuffer>, data: string) =>
        Effect.promise(() => crypto.subtle.verify("HMAC", key, signature, encoder.encode(data))),
    })),
  );

export const make = (secrets: SessionSecrets) =>
  Effect.gen(function* () {
    const root = yield* hmac(encoder.encode(Redacted.value(secrets.secret)));
    const password = Redacted.value(secrets.password);
    const passwordSignature = new Uint8Array(yield* root.sign(password));
    const sessions = yield* hmac(yield* root.sign(`session-key:${password}`));

    const issue = Effect.gen(function* () {
      const expiresAt = (yield* Clock.currentTimeMillis) + SESSION_TTL_SECONDS * 1000;
      const payload = `${VERSION}.${expiresAt}`;
      return `${payload}.${toBase64Url(yield* sessions.sign(payload))}`;
    });

    const verify = Effect.fn("Session.verify")(function* (token: string) {
      const [version, expiresAt, signature] = token.split(".");
      if (version !== VERSION || expiresAt === undefined || signature === undefined) {
        return false;
      }
      const bytes = fromBase64Url(signature);
      if (bytes === undefined) {
        return false;
      }
      if (!(yield* sessions.verify(bytes, `${version}.${expiresAt}`))) {
        return false;
      }
      return Number(expiresAt) > (yield* Clock.currentTimeMillis);
    });

    const checkPassword = (candidate: string) => root.verify(passwordSignature, candidate);

    return Session.of({ issue, verify, checkPassword });
  });

// The one account's sign-in. The password is `ADMIN_PASSWORD`; a session is a cookie holding its
// expiry signed with `SESSION_SECRET` (HMAC-SHA-256), so nothing is stored. Signing out clears the
// cookie; rotating the secret signs every browser out.
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";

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

const toBase64Url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> | undefined => {
  try {
    const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return undefined;
  }
};

export const make = (secrets: SessionSecrets) =>
  Effect.gen(function* () {
    const key = yield* Effect.promise(() =>
      crypto.subtle.importKey(
        "raw",
        encoder.encode(Redacted.value(secrets.secret)),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"],
      ),
    );
    const sign = (data: string) =>
      Effect.promise(() => crypto.subtle.sign("HMAC", key, encoder.encode(data)));
    // `verify` compares in constant time, so a wrong guess learns nothing from the timing.
    const verifySignature = (signature: Uint8Array<ArrayBuffer>, data: string) =>
      Effect.promise(() => crypto.subtle.verify("HMAC", key, signature, encoder.encode(data)));

    const passwordSignature = new Uint8Array(yield* sign(Redacted.value(secrets.password)));

    const issue = Effect.gen(function* () {
      const expiresAt = (yield* Clock.currentTimeMillis) + SESSION_TTL_SECONDS * 1000;
      const payload = `${VERSION}.${expiresAt}`;
      return `${payload}.${toBase64Url(yield* sign(payload))}`;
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
      if (!(yield* verifySignature(bytes, `${version}.${expiresAt}`))) {
        return false;
      }
      return Number(expiresAt) > (yield* Clock.currentTimeMillis);
    });

    const checkPassword = (candidate: string) => verifySignature(passwordSignature, candidate);

    return Session.of({ issue, verify, checkPassword });
  });

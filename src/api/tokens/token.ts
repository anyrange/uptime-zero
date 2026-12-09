// The rules of read-only API tokens. A token is `uz_` and 32 random bytes; only its SHA-256 is
// stored, which is enough for 256 random bits (no salt or slow hash needed). Pure, so they are
// tested without D1.
import * as Effect from "effect/Effect";

import { toBase64Url } from "../auth/base64url.ts";

const PREFIX = "uz_";
/** `uz_` and 32 bytes of base64url. */
const TOKEN = /^uz_[A-Za-z0-9_-]{43}$/;
/** How much of a token the settings page shows: enough to tell tokens apart, nothing to guess. */
const SHOWN_LENGTH = PREFIX.length + 6;

/** How stale `lastUsedAt` may get before a request updates it, so a busy token rarely writes. */
export const LAST_USED_RESOLUTION_MS = 5 * 60 * 1000;

export const makeToken = () => PREFIX + toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export const tokenPrefix = (token: string) => token.slice(0, SHOWN_LENGTH);

/** Hex SHA-256: how a token is stored and looked up. */
export const hashToken = (token: string) =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))).pipe(
    Effect.map((digest) =>
      Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
    ),
  );

/**
 * The token in an `Authorization: Bearer <token>` header; `undefined` for anything that cannot be
 * one, so a malformed header costs no database read.
 */
export function bearerToken(header: string | undefined): string | undefined {
  const match = /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(header ?? "");
  const token = match?.[1];
  return token !== undefined && TOKEN.test(token) ? token : undefined;
}

export const isStale = (lastUsedAt: number | null, now: number) =>
  lastUsedAt === null || now - lastUsedAt >= LAST_USED_RESOLUTION_MS;

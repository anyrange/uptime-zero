// Signing in and out are plain HTTP routes, not RPCs, because they set the HttpOnly cookie that
// every RPC then carries. The `Authorization` RPC middleware checks that cookie, or else a
// Cloudflare Access token (`CloudflareAccess.ts`).
//
// `GET /auth/access` trades a valid Access token for a session cookie: it is the one path an
// Access application must protect, and the sign-in page links to it.
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Cookies from "effect/http/Cookies";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import { Authorization, Unauthorized } from "#/contracts/rpc.ts";

import { CloudflareAccess } from "./CloudflareAccess.ts";
import * as Session from "./Session.ts";

/** Counts sign-in attempts per client address; `false` once the address is over its limit. */
export type LoginLimiter = (key: string) => Effect.Effect<boolean>;

const LoginBody = Schema.Struct({ password: Schema.String.check(Schema.isMaxLength(256)) });

const cookieOptions = (request: HttpServerRequest.HttpServerRequest) => ({
  httpOnly: true,
  // `alchemy dev` serves plain http on localhost; everything deployed is https.
  secure: new URL(request.url, "http://localhost").protocol === "https:",
  sameSite: "strict" as const,
  path: "/",
});

export const layerRoutes = (allowLogin: LoginLimiter) =>
  Layer.unwrap(
    Effect.gen(function* () {
      // Taken when the routes are built, so handlers need nothing beyond the request.
      const session = yield* Session.Session;
      const access = yield* CloudflareAccess;
      const startSession = (
        request: HttpServerRequest.HttpServerRequest,
        response: HttpServerResponse.HttpServerResponse,
      ) =>
        Effect.gen(function* () {
          return yield* response.pipe(
            HttpServerResponse.setCookie(Session.COOKIE, yield* session.issue, {
              ...cookieOptions(request),
              maxAge: `${Session.SESSION_TTL_SECONDS} seconds`,
            }),
            Effect.orDie,
          );
        });
      return Layer.mergeAll(
        HttpRouter.add(
          "POST",
          "/auth/login",
          Effect.gen(function* () {
            const request = yield* HttpServerRequest.HttpServerRequest;
            const address = request.headers["cf-connecting-ip"] ?? "unknown";
            if (!(yield* allowLogin(address))) {
              return HttpServerResponse.empty({ status: 429 });
            }
            const body = yield* HttpServerRequest.schemaBodyJson(LoginBody).pipe(Effect.option);
            if (body._tag === "None" || !(yield* session.checkPassword(body.value.password))) {
              return HttpServerResponse.empty({ status: 401 });
            }
            return yield* startSession(request, HttpServerResponse.empty({ status: 204 }));
          }),
        ),
        HttpRouter.add(
          "GET",
          "/auth/access",
          Effect.gen(function* () {
            const request = yield* HttpServerRequest.HttpServerRequest;
            if (!(yield* access.admits(request.headers))) {
              return HttpServerResponse.text(
                "Cloudflare Access did not sign this request in. Sign in with the password instead.",
                { status: 403 },
              );
            }
            return yield* startSession(request, HttpServerResponse.redirect("/", { status: 303 }));
          }),
        ),
        HttpRouter.add(
          "POST",
          "/auth/logout",
          Effect.gen(function* () {
            const request = yield* HttpServerRequest.HttpServerRequest;
            return yield* HttpServerResponse.empty({ status: 204 }).pipe(
              HttpServerResponse.expireCookie(Session.COOKIE, cookieOptions(request)),
              Effect.orDie,
            );
          }),
        ),
      );
    }),
  );

/**
 * An Access token admits an RPC only from the app's own pages. The session cookie is
 * `SameSite=Strict`, but the Access cookie may be sent cross-site, so another site could otherwise
 * make the admin's browser call a procedure. Clients that are not browsers send no
 * `Sec-Fetch-Site`.
 */
const isSameOrigin = (headers: Readonly<Record<string, string | undefined>>) => {
  const site = headers["sec-fetch-site"];
  return site === undefined || site === "same-origin";
};

export const layerAuthorization = Layer.effect(
  Authorization,
  Effect.gen(function* () {
    const session = yield* Session.Session;
    const access = yield* CloudflareAccess;
    return Authorization.of((effect, { headers }) =>
      Effect.gen(function* () {
        const token = Cookies.parseHeader(headers.cookie ?? "")[Session.COOKIE];
        const signedIn =
          (token !== undefined && (yield* session.verify(token))) ||
          (isSameOrigin(headers) && (yield* access.admits(headers)));
        if (!signedIn) {
          return yield* new Unauthorized();
        }
        return yield* effect;
      }),
    );
  }),
);

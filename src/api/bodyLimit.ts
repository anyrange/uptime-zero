// Caps how much of a request body the Worker reads into memory. Anyone can POST to the Worker, and
// bodies are read whole, some before the caller is authenticated.
import * as Effect from "effect/Effect";
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as ByteSize from "effect/ByteSize";

/** Every route's cap. The largest body the app sends, a monitor import, stays under it. */
export const MAX_BODY = ByteSize.mebibytes(16);
/** The cap where a request holds a password or one JSON-RPC message. */
export const MAX_SMALL_BODY = ByteSize.kibibytes(64);

/**
 * Answers 413 to a request that declares a body over `limit`, without reading it. Reading a body
 * that turns out longer than `limit` stops there and fails with the reason `BodyTooLarge`.
 */
export const limitBody =
  (limit: ByteSize.ByteSize) =>
  <E, R>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      if (Number(request.headers["content-length"] ?? 0) > Number(limit)) {
        return HttpServerResponse.empty({ status: 413 });
      }
      return yield* handler;
    }).pipe(Effect.provideService(HttpIncomingMessage.MaxBodySize, limit));

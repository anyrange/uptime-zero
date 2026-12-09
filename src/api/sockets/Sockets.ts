// Raw TCP from the Worker (`cloudflare:sockets`): a TCP monitor's connection, and the expiry
// check's TLS hello. Each socket counts as one subrequest. Workers cannot connect to port 25, and
// usually not to addresses proxied by Cloudflare; the error says so in the admin's words.
//
// Callers bound every call with a timeout; the socket is closed when the call ends, however.
//
// `cloudflare:sockets` exists only in the Workers runtime, and Alchemy imports Api.ts in Node at
// deploy time, so the layer imports it when it is built, per event.
import type { connect } from "cloudflare:sockets";
import * as Context from "effect/Context";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export class SocketError extends Data.TaggedError("SocketError")<{ readonly message: string }> {}

export interface Address {
  readonly hostname: string;
  readonly port: number;
}

export class Sockets extends Context.Service<
  Sockets,
  {
    /** Opens a connection and closes it again. */
    readonly open: (address: Address) => Effect.Effect<void, SocketError>;
    /**
     * Sends `request`, then reads until `enough` says the bytes so far will do or the server
     * hangs up, and closes. Answers every byte read.
     */
    readonly exchange: (
      address: Address,
      request: Uint8Array,
      enough: (bytes: Uint8Array) => boolean,
    ) => Effect.Effect<Uint8Array, SocketError>;
  }
>()("uptime-zero/sockets/Sockets") {}

/** The runtime's message, with what it means for the admin when the address is off limits. */
const toSocketError = (cause: unknown) => {
  const message = cause instanceof Error ? cause.message : String(cause);
  return new SocketError({
    message: /cannot connect to the specified address|proxy request failed/i.test(message)
      ? "Workers cannot connect to this address (Cloudflare-proxied hosts and port 25 are blocked)"
      : message,
  });
};

type Connect = typeof connect;

const make = (connect: Connect) => {
  const connected = (address: Address) =>
    Effect.acquireRelease(
      Effect.try({
        try: () => connect({ hostname: address.hostname, port: address.port }),
        catch: toSocketError,
      }),
      (socket) => Effect.promise(() => socket.close().catch(() => undefined)),
    ).pipe(
      Effect.tap((socket) => Effect.tryPromise({ try: () => socket.opened, catch: toSocketError })),
    );

  const open = (address: Address) => connected(address).pipe(Effect.asVoid, Effect.scoped);

  const exchange = (
    address: Address,
    request: Uint8Array,
    enough: (bytes: Uint8Array) => boolean,
  ) =>
    Effect.gen(function* () {
      const socket = yield* connected(address);
      const writer = socket.writable.getWriter();
      yield* Effect.tryPromise({ try: () => writer.write(request), catch: toSocketError });
      writer.releaseLock();
      const reader = socket.readable.getReader();
      let bytes = new Uint8Array(0);
      while (!enough(bytes)) {
        const chunk = yield* Effect.tryPromise({ try: () => reader.read(), catch: toSocketError });
        if (chunk.done) {
          break;
        }
        const value = new Uint8Array(chunk.value);
        const next = new Uint8Array(bytes.length + value.length);
        next.set(bytes);
        next.set(value, bytes.length);
        bytes = next;
      }
      return bytes;
    }).pipe(Effect.scoped);

  return Sockets.of({ open, exchange });
};

export const layer = Layer.effect(
  Sockets,
  Effect.promise(() => import("cloudflare:sockets")).pipe(
    Effect.map((sockets) => make(sockets.connect)),
  ),
);

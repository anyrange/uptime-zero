// Probes a monitor: requests an HTTP monitor's URL and judges the response against its rules
// (`assertions.ts`), or opens a TCP monitor's connection and hangs up. Never fails:
// a timeout or a network error is a result, a down check, not an error. A down attempt is tried
// again up to `retries` times, `RETRY_DELAY` apart, before it counts.
//
// Request headers and the URL's query may carry credentials: they go on the request and nowhere
// else. Error text comes from the rules or names the kind of failure (`requestFailure`), never the
// URL or a header, because it is stored and the read-only API returns it.
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import type * as HttpClientResponse from "effect/http/HttpClientResponse";

import type { HttpConfig, ProbeConfig, TcpConfig } from "#/contracts/monitors.ts";

import { Sockets } from "../sockets/Sockets.ts";

import type { CheckResult } from "./Recorder.ts";
import { evaluate, MAX_BODY_BYTES, needsBody } from "./assertions.ts";

/**
 * How long a down attempt waits before the next one. Waiting costs no CPU, and the scheduler claims
 * a monitor before probing it, so a run that outlasts the minute cannot probe it twice.
 */
export const RETRY_DELAY = Duration.seconds(20);

const timedOut = (timeoutMs: number): CheckResult => ({
  outcome: "down",
  statusCode: null,
  latencyMs: null,
  error: `Timed out after ${timeoutMs} ms`,
});

/**
 * What went wrong with a request that got no response, without the URL: Effect's error message
 * names the request's URL, and so may the runtime's own message under it.
 */
export const requestFailure = (cause: unknown): string => {
  if (!HttpClientError.isHttpClientError(cause)) {
    return "Request failed";
  }
  const { reason } = cause;
  // Effect's descriptions are fixed text, never the request.
  if ("description" in reason && reason.description !== undefined) {
    return reason.description;
  }
  switch (reason._tag) {
    case "TransportError":
      return "Could not connect to the server";
    case "InvalidUrlError":
      return "Invalid URL";
    case "EncodeError":
      return "Could not encode the request body";
    default:
      return "Could not read the response";
  }
};

const USER_AGENT = "UptimeZero/2 (+https://github.com/anyrange/uptime-zero)";

export class Probe extends Context.Service<
  Probe,
  {
    /** One check: the first attempt and as many retries as it takes or `target.retries` allows. */
    readonly run: (target: ProbeConfig) => Effect.Effect<CheckResult>;
  }
>()("uptime-zero/checks/Probe") {}

/** The body's first `MAX_BODY_BYTES` as text; the rest is never downloaded. */
const readBody = (response: HttpClientResponse.HttpClientResponse) => {
  let read = 0;
  return response.stream.pipe(
    Stream.takeUntil((chunk) => {
      read += chunk.byteLength;
      return read >= MAX_BODY_BYTES;
    }),
    Stream.runCollect,
    Effect.map((chunks) => {
      const bytes = new Uint8Array(Math.min(read, MAX_BODY_BYTES));
      let offset = 0;
      for (const chunk of chunks) {
        const part = chunk.subarray(0, bytes.length - offset);
        bytes.set(part, offset);
        offset += part.length;
      }
      return new TextDecoder().decode(bytes);
    }),
  );
};

const make = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;
  const sockets = yield* Sockets;

  /** Up once the connection opens; its latency is the time to open it. */
  const connectAttempt = Effect.fn("Probe.connect")(function* (target: TcpConfig) {
    const startedAt = yield* Clock.currentTimeMillis;
    const exit = yield* sockets
      .open({ hostname: target.host, port: target.port })
      .pipe(Effect.timeoutOption(Duration.millis(target.timeoutMs)), Effect.exit);
    if (Exit.isFailure(exit)) {
      const cause = Cause.squash(exit.cause);
      const error = cause instanceof Error ? cause.message : "Connection failed";
      return { outcome: "down", statusCode: null, latencyMs: null, error } as const;
    }
    if (Option.isNone(exit.value)) {
      return timedOut(target.timeoutMs);
    }
    const latencyMs = (yield* Clock.currentTimeMillis) - startedAt;
    const slow = target.degradedAboveMs !== null && latencyMs > target.degradedAboveMs;
    return {
      outcome: slow ? "degraded" : "up",
      statusCode: null,
      latencyMs,
      error: null,
    } as const;
  });

  const requestAttempt = Effect.fn("Probe.request")(function* (target: HttpConfig) {
    let request = HttpClientRequest.make(target.method)(target.url);
    if (target.body !== null) {
      // The admin's own Content-Type header, set below, wins over this guess.
      const json = /^\s*[[{]/.test(target.body);
      request = HttpClientRequest.bodyText(
        request,
        target.body,
        json ? "application/json" : "text/plain",
      );
    }
    request = HttpClientRequest.setHeaders(request, [
      ["user-agent", USER_AGENT],
      ...target.headers.map(({ name, value }) => [name, value] as const),
    ]);
    const withBody = needsBody(target.assertions);

    const startedAt = yield* Clock.currentTimeMillis;
    const exit = yield* Effect.gen(function* () {
      const response = yield* client.execute(request);
      const latencyMs = (yield* Clock.currentTimeMillis) - startedAt;
      const body = withBody ? yield* readBody(response) : null;
      return { status: response.status, latencyMs, body };
    }).pipe(Effect.timeoutOption(Duration.millis(target.timeoutMs)), Effect.exit);

    if (Exit.isFailure(exit)) {
      // DNS, TLS and connection failures, and a body that could not be read.
      const error = requestFailure(Cause.squash(exit.cause));
      return { outcome: "down", statusCode: null, latencyMs: null, error } as const;
    }
    if (Option.isNone(exit.value)) {
      return timedOut(target.timeoutMs);
    }
    const response = exit.value.value;
    const verdict = evaluate(target, response);
    return {
      outcome: verdict.outcome,
      statusCode: response.status,
      latencyMs: response.latencyMs,
      error: verdict.error,
    };
  });

  const attempt = (target: ProbeConfig): Effect.Effect<CheckResult> =>
    target.type === "tcp" ? connectAttempt(target) : requestAttempt(target);

  const run = Effect.fn("Probe.run")(function* (target: ProbeConfig) {
    let result: CheckResult = yield* attempt(target);
    for (let retry = 0; retry < target.retries && result.outcome === "down"; retry++) {
      yield* Effect.sleep(RETRY_DELAY);
      result = yield* attempt(target);
    }
    return result;
  });

  return Probe.of({ run });
});

export const layer = Layer.effect(Probe, make);

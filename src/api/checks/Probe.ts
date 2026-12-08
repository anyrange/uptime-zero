// Probes a monitor's URL once and reports what happened. Never fails: a timeout or a network error
// is a result, a down check, not an error.
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { MonitorMethod } from "#/contracts/monitors.ts";

export interface ProbeTarget {
  readonly url: string;
  readonly method: MonitorMethod;
  readonly timeoutMs: number;
}

export interface ProbeResult {
  readonly ok: boolean;
  readonly statusCode: number | null;
  readonly latencyMs: number | null;
  readonly error: string | null;
}

/** A redirect is followed; the final answer counts. 2xx and 3xx are up. */
const isUp = (status: number) => status >= 200 && status < 400;

export class Probe extends Context.Service<
  Probe,
  {
    readonly run: (target: ProbeTarget) => Effect.Effect<ProbeResult>;
  }
>()("uptime-zero/checks/Probe") {}

const make = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;

  const run = Effect.fn("Probe.run")(function* (target: ProbeTarget) {
    const startedAt = yield* Clock.currentTimeMillis;
    const request = HttpClientRequest.make(target.method)(target.url, {
      headers: { "user-agent": "UptimeZero/2 (+https://github.com/anyrange/uptime-zero)" },
    });
    const exit = yield* client
      .execute(request)
      .pipe(Effect.timeoutOption(Duration.millis(target.timeoutMs)), Effect.exit);
    const latencyMs = (yield* Clock.currentTimeMillis) - startedAt;

    if (Exit.isFailure(exit)) {
      // DNS, TLS and connection failures; the message names the cause, not the request.
      const cause = Cause.squash(exit.cause);
      const error = cause instanceof Error ? cause.message : "Request failed";
      return { ok: false, statusCode: null, latencyMs: null, error };
    }
    if (Option.isNone(exit.value)) {
      return {
        ok: false,
        statusCode: null,
        latencyMs: null,
        error: `Timed out after ${target.timeoutMs} ms`,
      };
    }
    const { status } = exit.value.value;
    return {
      ok: isUp(status),
      statusCode: status,
      latencyMs,
      error: isUp(status) ? null : `HTTP ${status}`,
    };
  });

  return Probe.of({ run });
});

export const layer = Layer.effect(Probe, make);

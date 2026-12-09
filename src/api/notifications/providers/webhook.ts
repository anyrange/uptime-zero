import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { WebhookConfig } from "#/contracts/channels/webhook.ts";

import type { AlertEvent } from "../message.ts";

/** The JSON a plain webhook receives: stable field names for whoever parses it. */
const body = (event: AlertEvent) =>
  event.kind === "test"
    ? { event: "test", channel: event.channelName, at: new Date(event.at).toISOString() }
    : {
        event: event.status === "down" ? "monitor.down" : "monitor.up",
        monitor: event.monitor,
        status: event.status,
        cause: event.cause,
        at: new Date(event.at).toISOString(),
      };

export const buildRequest = (config: WebhookConfig, event: AlertEvent) =>
  HttpClientRequest.post(config.url).pipe(
    HttpClientRequest.setHeaders(
      Object.fromEntries(config.headers.map((header) => [header.name, header.value])),
    ),
    HttpClientRequest.bodyJsonUnsafe(body(event)),
  );

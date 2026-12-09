import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { WebhookConfig } from "#/contracts/channels/webhook.ts";

import type { AlertEvent } from "../message.ts";

/** The JSON a plain webhook receives: stable field names for whoever parses it. */
const body = (event: AlertEvent) => {
  const at = new Date(event.at).toISOString();
  switch (event.kind) {
    case "test":
      return { event: "test", channel: event.channelName, at };
    case "expiring":
      return {
        event: "monitor.expiring",
        monitor: event.monitor,
        expiry: {
          kind: event.expiry.kind,
          target: event.expiry.target,
          expiresAt: new Date(event.expiry.expiresAt).toISOString(),
        },
        at,
      };
    case "status":
      return {
        event: event.status === "down" ? "monitor.down" : "monitor.up",
        monitor: event.monitor,
        status: event.status,
        cause: event.cause,
        at,
      };
  }
};

export const buildRequest = (config: WebhookConfig, event: AlertEvent) =>
  HttpClientRequest.post(config.url).pipe(
    HttpClientRequest.setHeaders(
      Object.fromEntries(config.headers.map((header) => [header.name, header.value])),
    ),
    HttpClientRequest.bodyJsonUnsafe(body(event)),
  );

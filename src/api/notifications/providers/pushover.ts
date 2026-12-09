import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { PushoverConfig } from "#/contracts/channels/pushover.ts";

import { details, title, tone } from "../message.ts";
import type { AlertEvent } from "../message.ts";

/** Pushover priorities run −2–2; 1 bypasses quiet hours. 2 needs acknowledgement, so is not used. */
const PRIORITY = { down: 1, up: 0, test: 0 } as const;

export const buildRequest = (config: PushoverConfig, event: AlertEvent) =>
  HttpClientRequest.post("https://api.pushover.net/1/messages.json").pipe(
    HttpClientRequest.bodyJsonUnsafe({
      token: config.appToken,
      user: config.userKey,
      title: title(event),
      message: details(event),
      priority: PRIORITY[tone(event)],
      timestamp: Math.floor(event.at / 1000),
      url: event.kind === "status" ? (event.monitor.url ?? undefined) : undefined,
    }),
  );

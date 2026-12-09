import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { GotifyConfig } from "#/contracts/channels/gotify.ts";

import { details, title, tone, trimSlash } from "../message.ts";
import type { AlertEvent } from "../message.ts";

/** Gotify priorities run 0–10; clients notify with sound from 4 and loudly from 8. */
const PRIORITY = { down: 8, up: 5, expiring: 5, test: 5 } as const;

export const buildRequest = (config: GotifyConfig, event: AlertEvent) =>
  HttpClientRequest.post(`${trimSlash(config.serverUrl)}/message`).pipe(
    HttpClientRequest.setHeaders({ "x-gotify-key": config.appToken }),
    HttpClientRequest.bodyJsonUnsafe({
      title: title(event),
      message: details(event),
      priority: PRIORITY[tone(event)],
    }),
  );

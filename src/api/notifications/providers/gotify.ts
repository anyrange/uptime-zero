import type { GotifyConfig } from "#/contracts/channels/gotify.ts";

import { details, title, tone, trimSlash } from "../message.ts";
import type { AlertEvent, OutgoingRequest } from "../message.ts";

/** Gotify priorities run 0–10; clients notify with sound from 4 and loudly from 8. */
const PRIORITY = { down: 8, up: 5, test: 5 } as const;

export const buildRequest = (config: GotifyConfig, event: AlertEvent): OutgoingRequest => ({
  url: `${trimSlash(config.serverUrl)}/message`,
  headers: { "x-gotify-key": config.appToken },
  body: {
    title: title(event),
    message: details(event),
    priority: PRIORITY[tone(event)],
  },
});

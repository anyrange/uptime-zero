import type { NtfyConfig } from "#/contracts/channels/ntfy.ts";

import { details, title, tone, trimSlash } from "../message.ts";
import type { AlertEvent, OutgoingRequest } from "../message.ts";

const DEFAULT_SERVER = "https://ntfy.sh";
/** ntfy priorities run 1–5; 4 is "high" (a long vibration and a pop-over), 5 is for pagers. */
const PRIORITY = { down: 4, up: 3, test: 3 } as const;
const TAGS = { down: ["rotating_light"], up: ["white_check_mark"], test: ["bell"] } as const;

// JSON publishing goes to the server root and names the topic in the body.
export const buildRequest = (config: NtfyConfig, event: AlertEvent): OutgoingRequest => ({
  url: `${trimSlash(config.serverUrl ?? DEFAULT_SERVER)}/`,
  headers: config.token === undefined ? {} : { authorization: `Bearer ${config.token}` },
  body: {
    topic: config.topic,
    title: title(event),
    message: details(event),
    priority: PRIORITY[tone(event)],
    tags: TAGS[tone(event)],
    // Tapping the notification opens the monitored URL; JSON drops it for a test.
    click: event.kind === "status" ? event.monitor.url : undefined,
  },
});

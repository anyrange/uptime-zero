import type { GoogleChatConfig } from "#/contracts/channels/google-chat.ts";

import { ICON, details, title, tone } from "../message.ts";
import type { AlertEvent, OutgoingRequest } from "../message.ts";

export const buildRequest = (config: GoogleChatConfig, event: AlertEvent): OutgoingRequest => ({
  url: config.webhookUrl,
  headers: {},
  body: { text: `${ICON[tone(event)]} *${title(event)}*\n${details(event)}` },
});

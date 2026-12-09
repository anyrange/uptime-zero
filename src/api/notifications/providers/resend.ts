import type { ResendConfig } from "#/contracts/channels/resend.ts";

import { details, title } from "../message.ts";
import type { AlertEvent, OutgoingRequest } from "../message.ts";

export const buildRequest = (config: ResendConfig, event: AlertEvent): OutgoingRequest => ({
  url: "https://api.resend.com/emails",
  headers: { authorization: `Bearer ${config.apiKey}` },
  body: {
    from: config.from,
    to: [config.to],
    subject: title(event),
    text: `${details(event)}\n\n${new Date(event.at).toISOString()}`,
  },
});

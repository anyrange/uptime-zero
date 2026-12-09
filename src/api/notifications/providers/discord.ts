import type { DiscordConfig } from "#/contracts/channels/discord.ts";

import { COLOR, details, title, tone } from "../message.ts";
import type { AlertEvent, OutgoingRequest } from "../message.ts";

export const buildRequest = (config: DiscordConfig, event: AlertEvent): OutgoingRequest => ({
  url: config.webhookUrl,
  headers: {},
  body: {
    embeds: [
      {
        title: title(event),
        description: details(event),
        color: COLOR[tone(event)],
        timestamp: new Date(event.at).toISOString(),
      },
    ],
  },
});

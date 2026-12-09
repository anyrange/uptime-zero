import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { DiscordConfig } from "#/contracts/channels/discord.ts";

import { COLOR, details, title, tone } from "../message.ts";
import type { AlertEvent } from "../message.ts";

export const buildRequest = (config: DiscordConfig, event: AlertEvent) =>
  HttpClientRequest.post(config.webhookUrl).pipe(
    HttpClientRequest.bodyJsonUnsafe({
      embeds: [
        {
          title: title(event),
          description: details(event),
          color: COLOR[tone(event)],
          timestamp: new Date(event.at).toISOString(),
        },
      ],
    }),
  );

import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { GoogleChatConfig } from "#/contracts/channels/google-chat.ts";

import { ICON, details, title, tone } from "../message.ts";
import type { AlertEvent } from "../message.ts";

export const buildRequest = (config: GoogleChatConfig, event: AlertEvent) =>
  HttpClientRequest.post(config.webhookUrl).pipe(
    HttpClientRequest.bodyJsonUnsafe({
      text: `${ICON[tone(event)]} *${title(event)}*\n${details(event)}`,
    }),
  );

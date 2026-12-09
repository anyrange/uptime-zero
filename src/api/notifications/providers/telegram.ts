import type { TelegramConfig } from "#/contracts/channels/telegram.ts";

import { ICON, details, title, tone } from "../message.ts";
import type { AlertEvent, OutgoingRequest } from "../message.ts";

export const buildRequest = (config: TelegramConfig, event: AlertEvent): OutgoingRequest => ({
  url: `https://api.telegram.org/bot${config.botToken}/sendMessage`,
  headers: {},
  body: {
    chat_id: config.chatId,
    text: `${ICON[tone(event)]} ${title(event)}\n${details(event)}`,
    link_preview_options: { is_disabled: true },
  },
});

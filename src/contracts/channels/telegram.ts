import * as Schema from "effect/Schema";

import { ChannelText } from "./fields.ts";

export const TelegramConfig = Schema.Struct({
  provider: Schema.Literal("telegram"),
  botToken: ChannelText,
  chatId: ChannelText,
});
export type TelegramConfig = typeof TelegramConfig.Type;

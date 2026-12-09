import * as Schema from "effect/Schema";

import { ChannelUrl } from "./fields.ts";

export const GoogleChatConfig = Schema.Struct({
  provider: Schema.Literal("google-chat"),
  webhookUrl: ChannelUrl,
});
export type GoogleChatConfig = typeof GoogleChatConfig.Type;

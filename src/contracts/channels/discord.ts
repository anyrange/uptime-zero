import * as Schema from "effect/Schema";

import { ChannelUrl } from "./fields.ts";

export const DiscordConfig = Schema.Struct({
  provider: Schema.Literal("discord"),
  webhookUrl: ChannelUrl,
});
export type DiscordConfig = typeof DiscordConfig.Type;

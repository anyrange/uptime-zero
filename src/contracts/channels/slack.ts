import * as Schema from "effect/Schema";

import { ChannelUrl } from "./fields.ts";

export const SlackConfig = Schema.Struct({
  provider: Schema.Literal("slack"),
  webhookUrl: ChannelUrl,
});
export type SlackConfig = typeof SlackConfig.Type;

import * as Schema from "effect/Schema";

import { ChannelText } from "./fields.ts";

export const PushoverConfig = Schema.Struct({
  provider: Schema.Literal("pushover"),
  appToken: ChannelText,
  userKey: ChannelText,
});
export type PushoverConfig = typeof PushoverConfig.Type;

import * as Schema from "effect/Schema";

import { ChannelText, ChannelUrl } from "./fields.ts";

export const GotifyConfig = Schema.Struct({
  provider: Schema.Literal("gotify"),
  serverUrl: ChannelUrl,
  appToken: ChannelText,
});
export type GotifyConfig = typeof GotifyConfig.Type;

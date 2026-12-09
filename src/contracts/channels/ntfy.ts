import * as Schema from "effect/Schema";

import { ChannelText, ChannelUrl } from "./fields.ts";

export const NtfyConfig = Schema.Struct({
  provider: Schema.Literal("ntfy"),
  /** A self-hosted server; https://ntfy.sh when absent. */
  serverUrl: Schema.optional(ChannelUrl),
  topic: ChannelText,
  /** An access token for a protected topic. */
  token: Schema.optional(ChannelText),
});
export type NtfyConfig = typeof NtfyConfig.Type;

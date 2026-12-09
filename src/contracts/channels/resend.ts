import * as Schema from "effect/Schema";

import { ChannelEmail, ChannelText } from "./fields.ts";

/** Email through Resend; `from` must be on a domain verified there. */
export const ResendConfig = Schema.Struct({
  provider: Schema.Literal("resend"),
  apiKey: ChannelText,
  from: ChannelText,
  to: ChannelEmail,
});
export type ResendConfig = typeof ResendConfig.Type;

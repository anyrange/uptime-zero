import * as Schema from "effect/Schema";

import { ChannelUrl } from "./fields.ts";

/** A Teams Workflows ("Post to a channel when a webhook request is received") URL. */
export const TeamsConfig = Schema.Struct({
  provider: Schema.Literal("teams"),
  webhookUrl: ChannelUrl,
});
export type TeamsConfig = typeof TeamsConfig.Type;

import * as Schema from "effect/Schema";

import { ChannelText, ChannelUrl } from "./fields.ts";

export const WebhookHeader = Schema.Struct({
  name: ChannelText,
  value: Schema.String.check(Schema.isMaxLength(2048)),
});
export type WebhookHeader = typeof WebhookHeader.Type;

export const WebhookConfig = Schema.Struct({
  provider: Schema.Literal("webhook"),
  url: ChannelUrl,
  headers: Schema.Array(WebhookHeader),
});
export type WebhookConfig = typeof WebhookConfig.Type;

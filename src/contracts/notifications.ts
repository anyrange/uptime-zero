// Notification channels: where alerts go when a monitor goes down or recovers.
import * as Schema from "effect/Schema";

import { isHttpUrl } from "./monitors.ts";

export const ChannelProvider = Schema.Literals(["discord", "telegram", "webhook"]);
export type ChannelProvider = typeof ChannelProvider.Type;

/** A provider endpoint. */
export const ChannelUrl = Schema.Trimmed.check(isHttpUrl, Schema.isMaxLength(2048));
/** A token or id the provider issued. */
export const ChannelText = Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(512));

export const WebhookHeader = Schema.Struct({
  name: ChannelText,
  value: Schema.String.check(Schema.isMaxLength(2048)),
});
export type WebhookHeader = typeof WebhookHeader.Type;

/** Where and how a channel delivers; the shape depends on the provider. */
export const ChannelConfig = Schema.Union([
  Schema.Struct({ provider: Schema.Literal("discord"), webhookUrl: ChannelUrl }),
  Schema.Struct({
    provider: Schema.Literal("telegram"),
    botToken: ChannelText,
    chatId: ChannelText,
  }),
  Schema.Struct({
    provider: Schema.Literal("webhook"),
    url: ChannelUrl,
    headers: Schema.Array(WebhookHeader),
  }),
]);
export type ChannelConfig = typeof ChannelConfig.Type;

export const ChannelInput = Schema.Struct({
  name: Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(100)),
  config: ChannelConfig,
  /** The monitors whose status changes this channel announces. */
  monitorIds: Schema.Array(Schema.String),
});
export type ChannelInput = typeof ChannelInput.Type;

export const Channel = Schema.Struct({
  ...ChannelInput.fields,
  id: Schema.String,
  createdAt: Schema.Number,
});
export type Channel = typeof Channel.Type;

export class ChannelNotFound extends Schema.TaggedError<ChannelNotFound>()("ChannelNotFound", {
  id: Schema.String,
}) {}

/** A test send that the provider refused or never answered; `reason` is shown to the admin. */
export class DeliveryFailed extends Schema.TaggedError<DeliveryFailed>()("DeliveryFailed", {
  reason: Schema.String,
}) {}

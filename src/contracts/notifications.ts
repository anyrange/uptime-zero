// Notification channels: where alerts go when a monitor goes down or recovers.
import * as Schema from "effect/Schema";

import { isHttpUrl } from "./monitors.ts";

export const ChannelProvider = Schema.Literals([
  "discord",
  "slack",
  "teams",
  "google-chat",
  "telegram",
  "ntfy",
  "pushover",
  "gotify",
  "resend",
  "webhook",
]);
export type ChannelProvider = typeof ChannelProvider.Type;

/** A provider endpoint. */
export const ChannelUrl = Schema.Trimmed.check(isHttpUrl, Schema.isMaxLength(2048));
/** A token or id the provider issued. */
export const ChannelText = Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(512));

/** One mailbox; the plain form keeps a typo from silently swallowing alerts. */
export const ChannelEmail = Schema.Trimmed.check(
  Schema.isPattern(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/),
  Schema.isMaxLength(254),
);

export const WebhookHeader = Schema.Struct({
  name: ChannelText,
  value: Schema.String.check(Schema.isMaxLength(2048)),
});
export type WebhookHeader = typeof WebhookHeader.Type;

/** Where and how a channel delivers; the shape depends on the provider. */
export const ChannelConfig = Schema.Union([
  Schema.Struct({ provider: Schema.Literal("discord"), webhookUrl: ChannelUrl }),
  Schema.Struct({ provider: Schema.Literal("slack"), webhookUrl: ChannelUrl }),
  /** A Teams Workflows ("Post to a channel when a webhook request is received") URL. */
  Schema.Struct({ provider: Schema.Literal("teams"), webhookUrl: ChannelUrl }),
  Schema.Struct({ provider: Schema.Literal("google-chat"), webhookUrl: ChannelUrl }),
  Schema.Struct({
    provider: Schema.Literal("telegram"),
    botToken: ChannelText,
    chatId: ChannelText,
  }),
  Schema.Struct({
    provider: Schema.Literal("ntfy"),
    /** A self-hosted server; https://ntfy.sh when absent. */
    serverUrl: Schema.optional(ChannelUrl),
    topic: ChannelText,
    /** An access token for a protected topic. */
    token: Schema.optional(ChannelText),
  }),
  Schema.Struct({
    provider: Schema.Literal("pushover"),
    appToken: ChannelText,
    userKey: ChannelText,
  }),
  Schema.Struct({
    provider: Schema.Literal("gotify"),
    serverUrl: ChannelUrl,
    appToken: ChannelText,
  }),
  /** Email through Resend; `from` must be on a domain verified there. */
  Schema.Struct({
    provider: Schema.Literal("resend"),
    apiKey: ChannelText,
    from: ChannelText,
    to: ChannelEmail,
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

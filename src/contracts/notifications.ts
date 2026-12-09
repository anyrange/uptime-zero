// Notification channels: where alerts go when a monitor goes down or recovers.
import * as Schema from "effect/Schema";

import { DiscordConfig } from "./channels/discord.ts";
import { GoogleChatConfig } from "./channels/google-chat.ts";
import { GotifyConfig } from "./channels/gotify.ts";
import { NtfyConfig } from "./channels/ntfy.ts";
import { PushoverConfig } from "./channels/pushover.ts";
import { ResendConfig } from "./channels/resend.ts";
import { SlackConfig } from "./channels/slack.ts";
import { TeamsConfig } from "./channels/teams.ts";
import { TelegramConfig } from "./channels/telegram.ts";
import { WebhookConfig } from "./channels/webhook.ts";

/**
 * Where and how a channel delivers; the shape depends on the provider. Each provider's config lives
 * in `channels/<provider>.ts`; the order here is the order the form offers them in.
 */
export const ChannelConfig = Schema.Union([
  DiscordConfig,
  SlackConfig,
  TeamsConfig,
  GoogleChatConfig,
  TelegramConfig,
  NtfyConfig,
  PushoverConfig,
  GotifyConfig,
  ResendConfig,
  WebhookConfig,
]).pipe(Schema.toTaggedUnion("provider"));
export type ChannelConfig = typeof ChannelConfig.Type;

export const ChannelProvider = Schema.Literals(ChannelConfig.discriminants);
export type ChannelProvider = typeof ChannelProvider.Type;

/** One provider's config, for code that handles each provider on its own. */
export type ChannelConfigOf<P extends ChannelProvider> = Extract<ChannelConfig, { provider: P }>;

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

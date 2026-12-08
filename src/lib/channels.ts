// The notification channel form works on one flat draft for every provider, so switching the
// provider keeps what was typed. `toChannelInput` keeps only the chosen provider's fields.
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { ChannelInput } from "#/contracts/notifications.ts";
import type { Channel, ChannelProvider } from "#/contracts/notifications.ts";
import { m } from "#/paraglide/messages.js";

/** Mutable arrays: the form edits headers and monitors in place. */
export interface ChannelDraft {
  readonly name: string;
  readonly provider: ChannelProvider;
  readonly webhookUrl: string;
  readonly botToken: string;
  readonly chatId: string;
  readonly url: string;
  readonly headers: Array<{ name: string; value: string }>;
  readonly monitorIds: Array<string>;
}

export function toChannelDraft(channel?: Channel): ChannelDraft {
  const draft: ChannelDraft = {
    name: channel?.name ?? "",
    provider: channel?.config.provider ?? "discord",
    webhookUrl: "",
    botToken: "",
    chatId: "",
    url: "",
    headers: [],
    monitorIds: [...(channel?.monitorIds ?? [])],
  };
  if (channel === undefined) {
    return draft;
  }
  const { config } = channel;
  return config.provider === "webhook"
    ? { ...draft, ...config, headers: config.headers.map((header) => ({ ...header })) }
    : { ...draft, ...config };
}

/** The draft as the server takes it, or `undefined` when a field is still invalid. */
export function toChannelInput(draft: ChannelDraft): ChannelInput | undefined {
  const config =
    draft.provider === "discord"
      ? { provider: draft.provider, webhookUrl: draft.webhookUrl.trim() }
      : draft.provider === "telegram"
        ? { provider: draft.provider, botToken: draft.botToken.trim(), chatId: draft.chatId.trim() }
        : {
            provider: draft.provider,
            url: draft.url.trim(),
            headers: draft.headers.map((header) => ({ ...header, name: header.name.trim() })),
          };
  const decoded = Schema.decodeUnknownExit(ChannelInput)({
    name: draft.name.trim(),
    config,
    monitorIds: draft.monitorIds,
  });
  return Exit.isSuccess(decoded) ? decoded.value : undefined;
}

export function providerLabel(provider: ChannelProvider): string {
  switch (provider) {
    case "discord":
      return m.channel_provider_discord();
    case "telegram":
      return m.channel_provider_telegram();
    case "webhook":
      return m.channel_provider_webhook();
  }
}

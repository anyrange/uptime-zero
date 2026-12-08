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
  /** ntfy (blank for ntfy.sh) and Gotify. */
  readonly serverUrl: string;
  readonly topic: string;
  /** ntfy's optional access token. */
  readonly token: string;
  /** Pushover and Gotify. */
  readonly appToken: string;
  readonly userKey: string;
  readonly apiKey: string;
  readonly from: string;
  readonly to: string;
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
    serverUrl: "",
    topic: "",
    token: "",
    appToken: "",
    userKey: "",
    apiKey: "",
    from: "",
    to: "",
    url: "",
    headers: [],
    monitorIds: [...(channel?.monitorIds ?? [])],
  };
  if (channel === undefined) {
    return draft;
  }
  const { config } = channel;
  switch (config.provider) {
    case "webhook":
      return { ...draft, ...config, headers: config.headers.map((header) => ({ ...header })) };
    case "ntfy":
      return { ...draft, ...config, serverUrl: config.serverUrl ?? "", token: config.token ?? "" };
    default:
      return { ...draft, ...config };
  }
}

/** The chosen provider's fields, trimmed; blank optional fields are left out. */
function toConfig(draft: ChannelDraft) {
  switch (draft.provider) {
    case "discord":
    case "slack":
    case "teams":
    case "google-chat":
      return { provider: draft.provider, webhookUrl: draft.webhookUrl.trim() };
    case "telegram":
      return {
        provider: draft.provider,
        botToken: draft.botToken.trim(),
        chatId: draft.chatId.trim(),
      };
    case "ntfy": {
      const serverUrl = draft.serverUrl.trim();
      const token = draft.token.trim();
      return {
        provider: draft.provider,
        topic: draft.topic.trim(),
        serverUrl: serverUrl === "" ? undefined : serverUrl,
        token: token === "" ? undefined : token,
      };
    }
    case "pushover":
      return {
        provider: draft.provider,
        appToken: draft.appToken.trim(),
        userKey: draft.userKey.trim(),
      };
    case "gotify":
      return {
        provider: draft.provider,
        serverUrl: draft.serverUrl.trim(),
        appToken: draft.appToken.trim(),
      };
    case "resend":
      return {
        provider: draft.provider,
        apiKey: draft.apiKey.trim(),
        from: draft.from.trim(),
        to: draft.to.trim(),
      };
    case "webhook":
      return {
        provider: draft.provider,
        url: draft.url.trim(),
        headers: draft.headers.map((header) => ({ ...header, name: header.name.trim() })),
      };
  }
}

/** The draft as the server takes it, or `undefined` when a field is still invalid. */
export function toChannelInput(draft: ChannelDraft): ChannelInput | undefined {
  const decoded = Schema.decodeUnknownExit(ChannelInput)({
    name: draft.name.trim(),
    config: toConfig(draft),
    monitorIds: draft.monitorIds,
  });
  return Exit.isSuccess(decoded) ? decoded.value : undefined;
}

export function providerLabel(provider: ChannelProvider): string {
  switch (provider) {
    case "discord":
      return m.channel_provider_discord();
    case "slack":
      return m.channel_provider_slack();
    case "teams":
      return m.channel_provider_teams();
    case "google-chat":
      return m.channel_provider_google_chat();
    case "telegram":
      return m.channel_provider_telegram();
    case "ntfy":
      return m.channel_provider_ntfy();
    case "pushover":
      return m.channel_provider_pushover();
    case "gotify":
      return m.channel_provider_gotify();
    case "resend":
      return m.channel_provider_resend();
    case "webhook":
      return m.channel_provider_webhook();
  }
}

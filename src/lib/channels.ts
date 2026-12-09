// The notification channel form works on one flat draft for every provider, so switching the
// provider keeps what was typed. `toChannelInput` keeps only the chosen provider's fields.
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { ChannelInput } from "#/contracts/notifications.ts";
import type { Channel, ChannelConfigOf, ChannelProvider } from "#/contracts/notifications.ts";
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

/** What the form knows about one provider, besides its fields (`components/channel-form/`). */
interface ProviderEntry<P extends ChannelProvider> {
  readonly label: () => string;
  /** The provider's fields of the draft, trimmed; blank optional fields are left out. */
  readonly toConfig: (draft: ChannelDraft) => ChannelConfigOf<P>;
  /** The draft fields a saved config fills in. */
  readonly toDraft: (config: ChannelConfigOf<P>) => Partial<ChannelDraft>;
}

type ProviderEntries = { readonly [P in ChannelProvider]: ProviderEntry<P> };

const PROVIDERS: ProviderEntries = {
  discord: {
    label: m.channel_provider_discord,
    toConfig: (draft) => ({ provider: "discord", webhookUrl: draft.webhookUrl.trim() }),
    toDraft: (config) => config,
  },
  slack: {
    label: m.channel_provider_slack,
    toConfig: (draft) => ({ provider: "slack", webhookUrl: draft.webhookUrl.trim() }),
    toDraft: (config) => config,
  },
  teams: {
    label: m.channel_provider_teams,
    toConfig: (draft) => ({ provider: "teams", webhookUrl: draft.webhookUrl.trim() }),
    toDraft: (config) => config,
  },
  "google-chat": {
    label: m.channel_provider_google_chat,
    toConfig: (draft) => ({ provider: "google-chat", webhookUrl: draft.webhookUrl.trim() }),
    toDraft: (config) => config,
  },
  telegram: {
    label: m.channel_provider_telegram,
    toConfig: (draft) => ({
      provider: "telegram",
      botToken: draft.botToken.trim(),
      chatId: draft.chatId.trim(),
    }),
    toDraft: (config) => config,
  },
  ntfy: {
    label: m.channel_provider_ntfy,
    toConfig: (draft) => {
      const serverUrl = draft.serverUrl.trim();
      const token = draft.token.trim();
      return {
        provider: "ntfy",
        topic: draft.topic.trim(),
        serverUrl: serverUrl === "" ? undefined : serverUrl,
        token: token === "" ? undefined : token,
      };
    },
    toDraft: (config) => ({
      topic: config.topic,
      serverUrl: config.serverUrl ?? "",
      token: config.token ?? "",
    }),
  },
  pushover: {
    label: m.channel_provider_pushover,
    toConfig: (draft) => ({
      provider: "pushover",
      appToken: draft.appToken.trim(),
      userKey: draft.userKey.trim(),
    }),
    toDraft: (config) => config,
  },
  gotify: {
    label: m.channel_provider_gotify,
    toConfig: (draft) => ({
      provider: "gotify",
      serverUrl: draft.serverUrl.trim(),
      appToken: draft.appToken.trim(),
    }),
    toDraft: (config) => config,
  },
  resend: {
    label: m.channel_provider_resend,
    toConfig: (draft) => ({
      provider: "resend",
      apiKey: draft.apiKey.trim(),
      from: draft.from.trim(),
      to: draft.to.trim(),
    }),
    toDraft: (config) => config,
  },
  webhook: {
    label: m.channel_provider_webhook,
    toConfig: (draft) => ({
      provider: "webhook",
      url: draft.url.trim(),
      headers: draft.headers.map((header) => ({ ...header, name: header.name.trim() })),
    }),
    // A copy: the form edits headers in place.
    toDraft: (config) => ({
      url: config.url,
      headers: config.headers.map((header) => ({ ...header })),
    }),
  },
};

/** Takes the provider apart from its config so the entry and the config are typed together. */
const configToDraft = <P extends ChannelProvider>(provider: P, config: ChannelConfigOf<P>) =>
  PROVIDERS[provider].toDraft(config);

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
  return channel === undefined
    ? draft
    : { ...draft, ...configToDraft(channel.config.provider, channel.config) };
}

/** The draft as the server takes it, or `undefined` when a field is still invalid. */
export function toChannelInput(draft: ChannelDraft): ChannelInput | undefined {
  const decoded = Schema.decodeUnknownExit(ChannelInput)({
    name: draft.name.trim(),
    config: PROVIDERS[draft.provider].toConfig(draft),
    monitorIds: draft.monitorIds,
  });
  return Exit.isSuccess(decoded) ? decoded.value : undefined;
}

export const providerLabel = (provider: ChannelProvider) => PROVIDERS[provider].label();

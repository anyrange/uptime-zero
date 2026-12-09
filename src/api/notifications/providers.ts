// Which provider module builds a channel's request. The registry is keyed by every provider of
// `ChannelConfig`, so a provider without a module does not compile.
import type { ChannelConfig, ChannelConfigOf, ChannelProvider } from "#/contracts/notifications.ts";

import type { AlertEvent, OutgoingRequest } from "./message.ts";
import * as discord from "./providers/discord.ts";
import * as googleChat from "./providers/google-chat.ts";
import * as gotify from "./providers/gotify.ts";
import * as ntfy from "./providers/ntfy.ts";
import * as pushover from "./providers/pushover.ts";
import * as resend from "./providers/resend.ts";
import * as slack from "./providers/slack.ts";
import * as teams from "./providers/teams.ts";
import * as telegram from "./providers/telegram.ts";
import * as webhook from "./providers/webhook.ts";

/** What a provider module exports. */
interface Provider<P extends ChannelProvider> {
  readonly buildRequest: (config: ChannelConfigOf<P>, event: AlertEvent) => OutgoingRequest;
}

type Providers = { readonly [P in ChannelProvider]: Provider<P> };

const providers: Providers = {
  discord,
  slack,
  teams,
  "google-chat": googleChat,
  telegram,
  ntfy,
  pushover,
  gotify,
  resend,
  webhook,
};

/** Takes the provider apart from its config so the module and the config are typed together. */
const build = <P extends ChannelProvider>(
  provider: P,
  config: ChannelConfigOf<P>,
  event: AlertEvent,
) => providers[provider].buildRequest(config, event);

/** The request that delivers `event` to a channel. */
export const buildRequest = (config: ChannelConfig, event: AlertEvent) =>
  build(config.provider, config, event);

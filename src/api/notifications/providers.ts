// Which provider module builds a channel's request. `ChannelConfig.match` needs a handler for every
// provider of the union, so a provider without a module does not compile.
import { ChannelConfig } from "#/contracts/notifications.ts";

import type { AlertEvent } from "./message.ts";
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

/** The request that delivers `event` to a channel. */
export const buildRequest = (config: ChannelConfig, event: AlertEvent) =>
  ChannelConfig.match(config, {
    discord: (config) => discord.buildRequest(config, event),
    slack: (config) => slack.buildRequest(config, event),
    teams: (config) => teams.buildRequest(config, event),
    "google-chat": (config) => googleChat.buildRequest(config, event),
    telegram: (config) => telegram.buildRequest(config, event),
    ntfy: (config) => ntfy.buildRequest(config, event),
    pushover: (config) => pushover.buildRequest(config, event),
    gotify: (config) => gotify.buildRequest(config, event),
    resend: (config) => resend.buildRequest(config, event),
    webhook: (config) => webhook.buildRequest(config, event),
  });

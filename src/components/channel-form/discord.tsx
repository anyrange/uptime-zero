import { m } from "#/paraglide/messages.js";

import { channelFormOptions, withChannelForm } from "./form.ts";
import { WebhookUrlField } from "./webhook-url-field.tsx";

export const DiscordFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <WebhookUrlField form={form} placeholder="https://discord.com/api/webhooks/…">
      {m.channel_discord_hint()}
    </WebhookUrlField>
  ),
});

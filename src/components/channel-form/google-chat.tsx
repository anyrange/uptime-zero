import { m } from "#/paraglide/messages.js";

import { channelFormOptions, withChannelForm } from "./form.ts";
import { WebhookUrlField } from "./webhook-url-field.tsx";

export const GoogleChatFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <WebhookUrlField form={form} placeholder="https://chat.googleapis.com/v1/spaces/…">
      {m.channel_google_chat_hint()}
    </WebhookUrlField>
  ),
});

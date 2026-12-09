import { m } from "#/paraglide/messages.js";

import { channelFormOptions, withChannelForm } from "./form.ts";
import { WebhookUrlField } from "./webhook-url-field.tsx";

export const SlackFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <WebhookUrlField form={form} placeholder="https://hooks.slack.com/services/…">
      {m.channel_slack_hint()}
    </WebhookUrlField>
  ),
});

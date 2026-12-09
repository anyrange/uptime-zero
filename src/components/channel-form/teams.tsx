import { m } from "#/paraglide/messages.js";

import { channelFormOptions, withChannelForm } from "./form.ts";
import { WebhookUrlField } from "./webhook-url-field.tsx";

export const TeamsFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <WebhookUrlField form={form} placeholder="https://…/workflows/…">
      {m.channel_teams_hint()}
    </WebhookUrlField>
  ),
});

import { HeaderList } from "#/components/header-list.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { m } from "#/paraglide/messages.js";

import { channelFormOptions, urlSchema, withChannelForm } from "./form.ts";

export const WebhookFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <>
      <form.Field name="url" validators={{ onChange: urlSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_url()}</FieldLabel>
            <Input
              id={field.name}
              type="url"
              className="font-mono"
              placeholder="https://"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            {field.state.meta.errors.length > 0 ? (
              <FieldError>{m.channel_url_invalid()}</FieldError>
            ) : (
              <FieldDescription>{m.channel_webhook_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="headers">
        {(field) => (
          <FieldSet>
            <FieldLegend variant="label">{m.channel_headers()}</FieldLegend>
            <HeaderList
              value={field.state.value}
              onChange={(headers) => field.handleChange(headers)}
            />
          </FieldSet>
        )}
      </form.Field>
    </>
  ),
});

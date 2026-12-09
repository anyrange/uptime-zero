// The one field of the chat providers that take an incoming webhook URL. The children are the
// hint shown below it; the placeholder shows what the provider's URL looks like, so the admin can
// tell they copied the right one.
import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { m } from "#/paraglide/messages.js";

import { channelFormOptions, urlSchema, withChannelForm } from "./form.ts";

export const WebhookUrlField = withChannelForm({
  ...channelFormOptions,
  props: { placeholder: "" },
  render: ({ form, placeholder, children }) => (
    <form.Field name="webhookUrl" validators={{ onChange: urlSchema }}>
      {(field) => (
        <Field data-invalid={field.state.meta.errors.length > 0}>
          <FieldLabel htmlFor={field.name}>{m.channel_webhook_url()}</FieldLabel>
          <Input
            id={field.name}
            type="url"
            className="font-mono"
            placeholder={placeholder}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            aria-invalid={field.state.meta.errors.length > 0}
          />
          {field.state.meta.errors.length > 0 ? (
            <FieldError>{m.channel_url_invalid()}</FieldError>
          ) : (
            <FieldDescription>{children}</FieldDescription>
          )}
        </Field>
      )}
    </form.Field>
  ),
});

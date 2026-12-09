import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { m } from "#/paraglide/messages.js";

import { channelFormOptions, emailSchema, textSchema, withChannelForm } from "./form.ts";

export const ResendFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <>
      <form.Field name="apiKey" validators={{ onChange: textSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_api_key()}</FieldLabel>
            <Input
              id={field.name}
              type="password"
              autoComplete="off"
              className="font-mono"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            {field.state.meta.errors.length > 0 ? (
              <FieldError>{m.channel_required()}</FieldError>
            ) : (
              <FieldDescription>{m.channel_resend_api_key_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="from" validators={{ onChange: textSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_from()}</FieldLabel>
            <Input
              id={field.name}
              className="font-mono"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            {field.state.meta.errors.length > 0 ? (
              <FieldError>{m.channel_required()}</FieldError>
            ) : (
              <FieldDescription>{m.channel_from_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="to" validators={{ onChange: emailSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_to()}</FieldLabel>
            <Input
              id={field.name}
              type="email"
              className="font-mono"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            {field.state.meta.errors.length > 0 ? (
              <FieldError>{m.channel_email_invalid()}</FieldError>
            ) : (
              <FieldDescription>{m.channel_to_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
    </>
  ),
});

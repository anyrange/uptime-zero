import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { m } from "#/paraglide/messages.js";

import { channelFormOptions, textSchema, withChannelForm } from "./form.ts";

export const PushoverFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <>
      <form.Field name="appToken" validators={{ onChange: textSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_app_token()}</FieldLabel>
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
              <FieldDescription>{m.channel_pushover_app_token_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="userKey" validators={{ onChange: textSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_user_key()}</FieldLabel>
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
              <FieldDescription>{m.channel_user_key_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
    </>
  ),
});

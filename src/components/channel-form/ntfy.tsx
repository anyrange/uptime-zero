import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { m } from "#/paraglide/messages.js";

import {
  channelFormOptions,
  optionalTextSchema,
  optionalUrlSchema,
  textSchema,
  withChannelForm,
} from "./form.ts";

export const NtfyFields = withChannelForm({
  ...channelFormOptions,
  render: ({ form }) => (
    <>
      <form.Field name="serverUrl" validators={{ onChange: optionalUrlSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_server_url()}</FieldLabel>
            <Input
              id={field.name}
              type="url"
              placeholder="https://ntfy.sh"
              className="font-mono"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            {field.state.meta.errors.length > 0 ? (
              <FieldError>{m.channel_url_invalid()}</FieldError>
            ) : (
              <FieldDescription>{m.channel_ntfy_server_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="topic" validators={{ onChange: textSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_topic()}</FieldLabel>
            <Input
              id={field.name}
              className="w-64 font-mono"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            {field.state.meta.errors.length > 0 ? (
              <FieldError>{m.channel_required()}</FieldError>
            ) : (
              <FieldDescription>{m.channel_topic_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="token" validators={{ onChange: optionalTextSchema }}>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor={field.name}>{m.channel_access_token()}</FieldLabel>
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
              <FieldDescription>{m.channel_ntfy_token_hint()}</FieldDescription>
            )}
          </Field>
        )}
      </form.Field>
    </>
  ),
});

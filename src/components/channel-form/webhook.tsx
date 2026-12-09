import { PlusIcon, XIcon } from "@phosphor-icons/react";

import { Button } from "#/components/ui/button.tsx";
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
      <form.Field name="headers" mode="array">
        {(field) => (
          <FieldSet>
            <FieldLegend variant="label">{m.channel_headers()}</FieldLegend>
            {field.state.value.map((_, index) => (
              // Headers have no id of their own; their position is their identity.
              <div key={index} className="flex items-center gap-2">
                <form.Field name={`headers[${index}].name`}>
                  {(sub) => (
                    <Input
                      aria-label={m.channel_header_name()}
                      placeholder={m.channel_header_name()}
                      className="font-mono"
                      value={sub.state.value}
                      onChange={(event) => sub.handleChange(event.target.value)}
                    />
                  )}
                </form.Field>
                <form.Field name={`headers[${index}].value`}>
                  {(sub) => (
                    <Input
                      aria-label={m.channel_header_value()}
                      placeholder={m.channel_header_value()}
                      className="font-mono"
                      value={sub.state.value}
                      onChange={(event) => sub.handleChange(event.target.value)}
                    />
                  )}
                </form.Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={m.channel_header_remove()}
                  onClick={() => field.removeValue(index)}
                >
                  <XIcon />
                </Button>
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => field.pushValue({ name: "", value: "" })}
              >
                <PlusIcon />
                {m.channel_header_add()}
              </Button>
            </div>
          </FieldSet>
        )}
      </form.Field>
    </>
  ),
});

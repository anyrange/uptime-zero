// Creating and editing a notification channel: where alerts go, and for which monitors. Each field
// is checked against the shared contract schema; the form words the problem itself (Paraglide).
import { useForm } from "@tanstack/react-form";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { MonitorPicker } from "#/components/monitor-picker.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import type { Monitor } from "#/contracts/monitors.ts";
import {
  ChannelInput,
  ChannelProvider,
  ChannelText,
  ChannelUrl,
} from "#/contracts/notifications.ts";
import { providerLabel, toChannelInput } from "#/lib/channels.ts";
import type { ChannelDraft } from "#/lib/channels.ts";
import { m } from "#/paraglide/messages.js";

const nameSchema = Schema.toStandardSchemaV1(ChannelInput.fields.name);
const urlSchema = Schema.toStandardSchemaV1(ChannelUrl);
const textSchema = Schema.toStandardSchemaV1(ChannelText);

export function ChannelForm(props: {
  readonly id: string;
  readonly initial: ChannelDraft;
  readonly monitors: ReadonlyArray<Monitor>;
  /** Saves the channel; resolves `false` when saving failed and the form should stay. */
  readonly onSubmit: (input: ChannelInput) => Promise<boolean>;
}) {
  const [failed, setFailed] = useState(false);
  const form = useForm({
    defaultValues: props.initial,
    onSubmit: async ({ value }) => {
      const input = toChannelInput(value);
      setFailed(input === undefined || !(await props.onSubmit(input)));
    },
  });

  return (
    <form
      id={props.id}
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="name" validators={{ onChange: nameSchema }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.channel_name()}</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                placeholder={m.channel_name_placeholder()}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
              />
              {field.state.meta.errors.length > 0 && (
                <FieldError>{m.channel_name_invalid()}</FieldError>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="provider">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>{m.channel_provider()}</FieldLabel>
              <Select
                value={field.state.value}
                onValueChange={(value) => {
                  if (Schema.is(ChannelProvider)(value)) {
                    field.handleChange(value);
                  }
                }}
              >
                <SelectTrigger id={field.name} className="w-48">
                  <SelectValue>{providerLabel(field.state.value)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ChannelProvider.literals.map((provider) => (
                    <SelectItem key={provider} value={provider}>
                      {providerLabel(provider)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.values.provider}>
          {(provider) => (
            <>
              {provider === "discord" && (
                <form.Field name="webhookUrl" validators={{ onChange: urlSchema }}>
                  {(field) => (
                    <Field data-invalid={field.state.meta.errors.length > 0}>
                      <FieldLabel htmlFor={field.name}>{m.channel_webhook_url()}</FieldLabel>
                      <Input
                        id={field.name}
                        type="url"
                        className="font-mono"
                        placeholder="https://discord.com/api/webhooks/…"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                        aria-invalid={field.state.meta.errors.length > 0}
                      />
                      {field.state.meta.errors.length > 0 ? (
                        <FieldError>{m.channel_url_invalid()}</FieldError>
                      ) : (
                        <FieldDescription>{m.channel_discord_hint()}</FieldDescription>
                      )}
                    </Field>
                  )}
                </form.Field>
              )}

              {provider === "telegram" && (
                <>
                  <form.Field name="botToken" validators={{ onChange: textSchema }}>
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0}>
                        <FieldLabel htmlFor={field.name}>{m.channel_bot_token()}</FieldLabel>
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
                          <FieldDescription>{m.channel_bot_token_hint()}</FieldDescription>
                        )}
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name="chatId" validators={{ onChange: textSchema }}>
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0}>
                        <FieldLabel htmlFor={field.name}>{m.channel_chat_id()}</FieldLabel>
                        <Input
                          id={field.name}
                          className="w-48 font-mono"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                          aria-invalid={field.state.meta.errors.length > 0}
                        />
                        {field.state.meta.errors.length > 0 ? (
                          <FieldError>{m.channel_required()}</FieldError>
                        ) : (
                          <FieldDescription>{m.channel_chat_id_hint()}</FieldDescription>
                        )}
                      </Field>
                    )}
                  </form.Field>
                </>
              )}

              {provider === "webhook" && (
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
              )}
            </>
          )}
        </form.Subscribe>

        <form.Field name="monitorIds">
          {(field) => (
            <FieldSet>
              <FieldLegend variant="label">{m.channel_monitors()}</FieldLegend>
              <FieldDescription>{m.channel_monitors_hint()}</FieldDescription>
              <MonitorPicker
                monitors={props.monitors}
                value={field.state.value}
                onChange={(ids) => field.handleChange([...ids])}
              />
            </FieldSet>
          )}
        </form.Field>
      </FieldGroup>

      {failed && <p className="text-sm text-destructive">{m.channel_save_failed()}</p>}
    </form>
  );
}

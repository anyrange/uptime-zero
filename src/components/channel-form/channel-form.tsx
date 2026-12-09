// Creating and editing a notification channel: where alerts go, and for which monitors. Each field
// is checked against the shared contract schema; the form words the problem itself (Paraglide).
import * as Schema from "effect/Schema";
import { useState } from "react";

import { MonitorPicker } from "#/components/monitor-picker.tsx";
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
import { ChannelInput, ChannelProvider } from "#/contracts/notifications.ts";
import { providerLabel, toChannelInput } from "#/lib/channels.ts";
import type { ChannelDraft } from "#/lib/channels.ts";
import { m } from "#/paraglide/messages.js";

import { DiscordFields } from "./discord.tsx";
import { useChannelForm } from "./form.ts";
import { GoogleChatFields } from "./google-chat.tsx";
import { GotifyFields } from "./gotify.tsx";
import { NtfyFields } from "./ntfy.tsx";
import { PushoverFields } from "./pushover.tsx";
import { ResendFields } from "./resend.tsx";
import { SlackFields } from "./slack.tsx";
import { TeamsFields } from "./teams.tsx";
import { TelegramFields } from "./telegram.tsx";
import { WebhookFields } from "./webhook.tsx";

const nameSchema = Schema.toStandardSchemaV1(ChannelInput.fields.name);

/** A provider's fields: every provider module renders them from the channel form. */
type ProviderFields = typeof DiscordFields;

/** Each provider's fields; one module per provider, and none may be missing. */
const PROVIDER_FIELDS = {
  discord: DiscordFields,
  slack: SlackFields,
  teams: TeamsFields,
  "google-chat": GoogleChatFields,
  telegram: TelegramFields,
  ntfy: NtfyFields,
  pushover: PushoverFields,
  gotify: GotifyFields,
  resend: ResendFields,
  webhook: WebhookFields,
} satisfies { readonly [P in ChannelProvider]: ProviderFields };

export function ChannelForm(props: {
  readonly id: string;
  readonly initial: ChannelDraft;
  readonly monitors: ReadonlyArray<Monitor>;
  /** Saves the channel; resolves `false` when saving failed and the form should stay. */
  readonly onSubmit: (input: ChannelInput) => Promise<boolean>;
}) {
  const [failed, setFailed] = useState(false);
  const form = useChannelForm({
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
          {(provider) => {
            const Fields = PROVIDER_FIELDS[provider];
            return <Fields form={form} />;
          }}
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

// Creating and editing a monitor. Each field is checked against the shared `MonitorInput` schema,
// the same one the server decodes with; the form words the problem itself (Paraglide).
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { Button } from "#/components/ui/button.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { Switch } from "#/components/ui/switch.tsx";
import {
  MAX_INTERVAL_MINUTES,
  MAX_TIMEOUT_MS,
  MIN_INTERVAL_MINUTES,
  MIN_TIMEOUT_MS,
  MonitorInput,
  MonitorMethod,
} from "#/contracts/monitors.ts";
import { m } from "#/paraglide/messages.js";

export const newMonitor: MonitorInput = {
  name: "",
  url: "https://",
  method: "GET",
  intervalMinutes: 5,
  timeoutMs: 10_000,
  public: false,
};

const fieldSchema = <K extends keyof MonitorInput>(key: K) =>
  Schema.toStandardSchemaV1(MonitorInput.fields[key]);

export function MonitorForm(props: {
  readonly initial: MonitorInput;
  readonly submitLabel: string;
  /** Saves the monitor; resolves `false` when saving failed and the form should stay. */
  readonly onSubmit: (input: MonitorInput) => Promise<boolean>;
  readonly children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const form = useForm({
    defaultValues: props.initial,
    onSubmit: async ({ value }) => {
      setFailed(!(await props.onSubmit(Schema.decodeUnknownSync(MonitorInput)(value))));
    },
  });

  return (
    <form
      className="flex max-w-xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="name" validators={{ onChange: fieldSchema("name") }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.monitor_name()}</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
                autoFocus
              />
              {field.state.meta.errors.length > 0 && (
                <FieldError>{m.monitor_name_invalid()}</FieldError>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="url" validators={{ onChange: fieldSchema("url") }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.monitor_url()}</FieldLabel>
              <Input
                id={field.name}
                type="url"
                inputMode="url"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
              />
              {field.state.meta.errors.length > 0 && (
                <FieldError>{m.monitor_url_invalid()}</FieldError>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="method">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>{m.monitor_method()}</FieldLabel>
              <Select
                value={field.state.value}
                onValueChange={(value) => {
                  if (Schema.is(MonitorMethod)(value)) {
                    field.handleChange(value);
                  }
                }}
              >
                <SelectTrigger id={field.name} className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MonitorMethod.literals.map((method) => (
                    <SelectItem key={method} value={method}>
                      {method}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>{m.monitor_method_description()}</FieldDescription>
            </Field>
          )}
        </form.Field>

        <form.Field
          name="intervalMinutes"
          validators={{ onChange: fieldSchema("intervalMinutes") }}
        >
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.monitor_interval()}</FieldLabel>
              <Input
                id={field.name}
                type="number"
                min={MIN_INTERVAL_MINUTES}
                max={MAX_INTERVAL_MINUTES}
                className="w-32"
                value={Number.isNaN(field.state.value) ? "" : field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.valueAsNumber)}
                aria-invalid={field.state.meta.errors.length > 0}
              />
              {field.state.meta.errors.length > 0 ? (
                <FieldError>
                  {m.monitor_interval_invalid({
                    min: MIN_INTERVAL_MINUTES,
                    max: MAX_INTERVAL_MINUTES,
                  })}
                </FieldError>
              ) : (
                <FieldDescription>{m.monitor_interval_description()}</FieldDescription>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="timeoutMs" validators={{ onChange: fieldSchema("timeoutMs") }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.monitor_timeout()}</FieldLabel>
              <Input
                id={field.name}
                type="number"
                min={MIN_TIMEOUT_MS / 1000}
                max={MAX_TIMEOUT_MS / 1000}
                className="w-32"
                value={Number.isNaN(field.state.value) ? "" : field.state.value / 1000}
                onBlur={field.handleBlur}
                onChange={(event) =>
                  field.handleChange(Math.round(event.target.valueAsNumber * 1000))
                }
                aria-invalid={field.state.meta.errors.length > 0}
              />
              {field.state.meta.errors.length > 0 && (
                <FieldError>
                  {m.monitor_timeout_invalid({
                    min: MIN_TIMEOUT_MS / 1000,
                    max: MAX_TIMEOUT_MS / 1000,
                  })}
                </FieldError>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="public">
          {(field) => (
            <Field orientation="horizontal">
              <Switch
                id={field.name}
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
              <FieldLabel htmlFor={field.name}>{m.monitor_public()}</FieldLabel>
            </Field>
          )}
        </form.Field>
      </FieldGroup>

      {failed && <p className="text-sm text-destructive">{m.monitor_save_failed()}</p>}

      <div className="flex items-center gap-2">
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit || isSubmitting}>
              {props.submitLabel}
            </Button>
          )}
        </form.Subscribe>
        {props.children}
      </div>
    </form>
  );
}

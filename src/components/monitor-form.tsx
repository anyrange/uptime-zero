// Creating and editing a monitor: the request it sends, the rules its answer must pass, how often
// and how patiently it checks. Each field is checked against the shared `MonitorInput` schema, the
// same one the server decodes with; the form words the problem itself (Paraglide).
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { AssertionList } from "#/components/assertion-list.tsx";
import { HeaderList } from "#/components/header-list.tsx";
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
import { Textarea } from "#/components/ui/textarea.tsx";
import {
  isBodilessMethod,
  MAX_INTERVAL_MINUTES,
  MAX_REQUEST_BODY_LENGTH,
  MAX_RETRIES,
  MAX_TIMEOUT_MS,
  MIN_INTERVAL_MINUTES,
  MIN_TIMEOUT_MS,
  MonitorInput,
  MonitorMethod,
  RequestHeader,
} from "#/contracts/monitors.ts";
import { m } from "#/paraglide/messages.js";

export const newMonitor: MonitorInput = {
  name: "",
  url: "https://",
  method: "GET",
  intervalMinutes: 5,
  timeoutMs: 10_000,
  headers: [],
  body: null,
  assertions: [],
  retries: 0,
  degradedAboveMs: null,
};

const isHeader = Schema.is(RequestHeader);
const RETRY_OPTIONS = Array.from({ length: MAX_RETRIES + 1 }, (_, count) => count);
const retriesLabel = (count: number) =>
  count === 0 ? m.monitor_retries_none() : m.monitor_retries_count({ count });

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
      const input = Schema.decodeUnknownSync(MonitorInput)({
        ...value,
        headers: value.headers.map((header) => ({ ...header, name: header.name.trim() })),
        // A body typed before switching to GET or HEAD is not sent.
        body: isBodilessMethod(value.method) ? null : value.body,
      });
      setFailed(!(await props.onSubmit(input)));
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

        <Field>
          <FieldLabel htmlFor="url">{m.monitor_request()}</FieldLabel>
          <div className="flex gap-2">
            <form.Field name="method">
              {(field) => (
                <Select
                  value={field.state.value}
                  onValueChange={(value) => {
                    if (Schema.is(MonitorMethod)(value)) {
                      field.handleChange(value);
                    }
                  }}
                >
                  <SelectTrigger aria-label={m.monitor_method()} className="w-28 font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MonitorMethod.literals.map((method) => (
                      <SelectItem key={method} value={method} className="font-mono">
                        {method}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </form.Field>
            <form.Field name="url" validators={{ onChange: fieldSchema("url") }}>
              {(field) => (
                <Input
                  id={field.name}
                  type="url"
                  inputMode="url"
                  aria-label={m.monitor_url()}
                  className="flex-1 font-mono"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={field.state.meta.errors.length > 0}
                />
              )}
            </form.Field>
          </div>
          <form.Subscribe selector={(state) => state.fieldMeta.url?.errors.length ?? 0}>
            {(errors) => errors > 0 && <FieldError>{m.monitor_url_invalid()}</FieldError>}
          </form.Subscribe>
        </Field>

        <form.Field name="headers" validators={{ onChange: fieldSchema("headers") }}>
          {(field) => (
            <FieldSet data-invalid={field.state.meta.errors.length > 0}>
              <FieldLegend variant="label">{m.monitor_headers()}</FieldLegend>
              <FieldDescription>{m.monitor_headers_description()}</FieldDescription>
              <HeaderList
                value={field.state.value}
                onChange={(headers) => field.handleChange(headers)}
                isValid={(header) => isHeader({ ...header, name: header.name.trim() })}
              />
              {field.state.meta.errors.length > 0 && (
                <FieldError>{m.monitor_headers_invalid()}</FieldError>
              )}
            </FieldSet>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => isBodilessMethod(state.values.method)}>
          {(bodiless) =>
            !bodiless && (
              <form.Field name="body" validators={{ onChange: fieldSchema("body") }}>
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0}>
                    <FieldLabel htmlFor={field.name}>{m.monitor_body()}</FieldLabel>
                    <Textarea
                      id={field.name}
                      className="font-mono"
                      rows={4}
                      value={field.state.value ?? ""}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value === "" ? null : event.target.value)
                      }
                      aria-invalid={field.state.meta.errors.length > 0}
                    />
                    {field.state.meta.errors.length > 0 ? (
                      <FieldError>
                        {m.monitor_body_invalid({ max: MAX_REQUEST_BODY_LENGTH })}
                      </FieldError>
                    ) : (
                      <FieldDescription>{m.monitor_body_description()}</FieldDescription>
                    )}
                  </Field>
                )}
              </form.Field>
            )
          }
        </form.Subscribe>

        <form.Field name="assertions" validators={{ onChange: fieldSchema("assertions") }}>
          {(field) => (
            <FieldSet data-invalid={field.state.meta.errors.length > 0}>
              <FieldLegend variant="label">{m.monitor_assertions()}</FieldLegend>
              <FieldDescription>{m.monitor_assertions_description()}</FieldDescription>
              <AssertionList
                value={field.state.value}
                onChange={(rules) => field.handleChange(rules)}
              />
              {field.state.meta.errors.length > 0 && (
                <FieldError>{m.monitor_assertions_invalid()}</FieldError>
              )}
            </FieldSet>
          )}
        </form.Field>

        <div className="grid gap-7 sm:grid-cols-3 sm:gap-4">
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

          <form.Field
            name="degradedAboveMs"
            validators={{ onChange: fieldSchema("degradedAboveMs") }}
          >
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor={field.name}>{m.monitor_degraded_above()}</FieldLabel>
                <Input
                  id={field.name}
                  type="number"
                  min={1}
                  max={MAX_TIMEOUT_MS}
                  value={
                    field.state.value === null || Number.isNaN(field.state.value)
                      ? ""
                      : field.state.value
                  }
                  onBlur={field.handleBlur}
                  onChange={(event) =>
                    field.handleChange(
                      event.target.value === "" ? null : event.target.valueAsNumber,
                    )
                  }
                  aria-invalid={field.state.meta.errors.length > 0}
                />
                {field.state.meta.errors.length > 0 ? (
                  <FieldError>
                    {m.monitor_degraded_above_invalid({ max: MAX_TIMEOUT_MS })}
                  </FieldError>
                ) : (
                  <FieldDescription>{m.monitor_degraded_above_description()}</FieldDescription>
                )}
              </Field>
            )}
          </form.Field>
        </div>

        <form.Field name="retries">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>{m.monitor_retries()}</FieldLabel>
              <Select
                value={String(field.state.value)}
                onValueChange={(value) => field.handleChange(Number(value))}
              >
                <SelectTrigger id={field.name} className="w-40">
                  <SelectValue>{retriesLabel(field.state.value)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {RETRY_OPTIONS.map((count) => (
                    <SelectItem key={count} value={String(count)}>
                      {retriesLabel(count)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>{m.monitor_retries_description()}</FieldDescription>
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

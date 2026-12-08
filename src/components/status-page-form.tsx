// Creating and editing a status page: its name and address, logo, footer, whether it is live, and
// the monitors it lists. Fields are checked against the shared `StatusPageInput` schema.
import { useForm } from "@tanstack/react-form";
import { TrashIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import * as Schema from "effect/Schema";
import { useRef, useState } from "react";

import { MonitorPicker } from "#/components/monitor-picker.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "#/components/ui/input-group.tsx";
import { Switch } from "#/components/ui/switch.tsx";
import type { Monitor } from "#/contracts/monitors.ts";
import { StatusPageInput } from "#/contracts/status.ts";
import { readLogo, slugFromName, statusPagePath } from "#/lib/status-pages.ts";
import type { StatusPageSaveResult } from "#/lib/status-pages.ts";
import { m } from "#/paraglide/messages.js";

const nameSchema = Schema.toStandardSchemaV1(StatusPageInput.fields.name);
const slugSchema = Schema.toStandardSchemaV1(StatusPageInput.fields.slug);

export function StatusPageForm(props: {
  readonly initial: StatusPageInput;
  readonly monitors: ReadonlyArray<Monitor>;
  readonly submitLabel: string;
  readonly onSubmit: (input: StatusPageInput) => Promise<StatusPageSaveResult>;
  readonly children?: React.ReactNode;
}) {
  const [saved, setSaved] = useState<StatusPageSaveResult>("ok");
  const [logoError, setLogoError] = useState<"unsupported" | "too-large">();
  // A new page takes its address from its name until the address is typed in.
  const [slugTouched, setSlugTouched] = useState(props.initial.slug !== "");
  const logoInput = useRef<HTMLInputElement>(null);
  const form = useForm({
    defaultValues: props.initial,
    onSubmit: async ({ value }) => {
      setSaved(await props.onSubmit(Schema.decodeUnknownSync(StatusPageInput)(value)));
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
        <form.Field
          name="name"
          validators={{ onChange: nameSchema }}
          listeners={{
            onChange: ({ value }) => {
              if (!slugTouched) {
                form.setFieldValue("slug", slugFromName(value));
              }
            },
          }}
        >
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.status_page_name()}</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
                autoFocus
              />
              {field.state.meta.errors.length > 0 ? (
                <FieldError>{m.status_page_name_invalid()}</FieldError>
              ) : (
                <FieldDescription>{m.status_page_name_description()}</FieldDescription>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="slug" validators={{ onChange: slugSchema }}>
          {(field) => {
            const invalid = field.state.meta.errors.length > 0 || saved === "slug-taken";
            return (
              <Field data-invalid={invalid}>
                <FieldLabel htmlFor={field.name}>{m.status_page_slug()}</FieldLabel>
                <InputGroup>
                  <InputGroupAddon className="font-mono font-normal">
                    {statusPagePath("")}
                  </InputGroupAddon>
                  <InputGroupInput
                    id={field.name}
                    className="!pl-0.5 font-mono"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      setSlugTouched(true);
                      if (saved === "slug-taken") {
                        setSaved("ok");
                      }
                      field.handleChange(event.target.value);
                    }}
                    aria-invalid={invalid}
                  />
                </InputGroup>
                {saved === "slug-taken" ? (
                  <FieldError>{m.status_page_slug_taken()}</FieldError>
                ) : field.state.meta.errors.length > 0 ? (
                  <FieldError>{m.status_page_slug_invalid()}</FieldError>
                ) : (
                  <FieldDescription>{m.status_page_slug_description()}</FieldDescription>
                )}
              </Field>
            );
          }}
        </form.Field>

        <form.Field name="logo">
          {(field) => (
            <Field data-invalid={logoError !== undefined}>
              <FieldLabel>{m.status_page_logo()}</FieldLabel>
              <div className="flex items-center gap-3">
                <img
                  src={field.state.value ?? "/logo.svg"}
                  alt=""
                  className="size-10 rounded-md border object-contain"
                />
                <input
                  ref={logoInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file === undefined) {
                      return;
                    }
                    const logo = await readLogo(file);
                    if (logo === "unsupported" || logo === "too-large") {
                      setLogoError(logo);
                      return;
                    }
                    setLogoError(undefined);
                    field.handleChange(logo);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => logoInput.current?.click()}
                >
                  <UploadSimpleIcon />
                  {m.status_page_logo_upload()}
                </Button>
                {field.state.value !== null && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setLogoError(undefined);
                      field.handleChange(null);
                    }}
                  >
                    <TrashIcon />
                    {m.status_page_logo_remove()}
                  </Button>
                )}
              </div>
              {logoError === undefined ? (
                <FieldDescription>{m.status_page_logo_description()}</FieldDescription>
              ) : (
                <FieldError>
                  {logoError === "too-large"
                    ? m.status_page_logo_too_large()
                    : m.status_page_logo_unsupported()}
                </FieldError>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="enabled">
          {(field) => (
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor={field.name}>{m.status_page_enabled()}</FieldLabel>
                <FieldDescription>{m.status_page_enabled_description()}</FieldDescription>
              </FieldContent>
              <Switch
                id={field.name}
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
            </Field>
          )}
        </form.Field>

        <form.Field name="showPoweredBy">
          {(field) => (
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor={field.name}>{m.status_page_powered_by_label()}</FieldLabel>
                <FieldDescription>{m.status_page_powered_by_description()}</FieldDescription>
              </FieldContent>
              <Switch
                id={field.name}
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
            </Field>
          )}
        </form.Field>

        <form.Field name="monitorIds">
          {(field) => (
            <FieldSet>
              <FieldLegend variant="label">{m.status_page_monitors()}</FieldLegend>
              <FieldDescription>{m.status_page_monitors_hint()}</FieldDescription>
              <MonitorPicker
                monitors={props.monitors}
                value={field.state.value}
                onChange={(ids) => field.handleChange(ids)}
              />
            </FieldSet>
          )}
        </form.Field>
      </FieldGroup>

      {saved === "failed" && (
        <p className="text-sm text-destructive">{m.status_page_save_failed()}</p>
      )}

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

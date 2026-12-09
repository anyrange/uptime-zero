// Writing an incident: its title, impact, affected monitors and postmortem link, and for a new one
// its first update. Posting later updates is `IncidentUpdateForm`. Fields are checked against the
// shared `IncidentInput` and `IncidentUpdateInput` schemas.
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { impactLabel, incidentStateLabel } from "#/components/incident-status.tsx";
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
import { Textarea } from "#/components/ui/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group.tsx";
import {
  IncidentImpact,
  IncidentInput,
  IncidentState,
  IncidentUpdateInput,
  PostmortemUrl,
} from "#/contracts/incidents.ts";
import type { NewIncident } from "#/contracts/incidents.ts";
import type { Monitor } from "#/contracts/monitors.ts";
import { m } from "#/paraglide/messages.js";

const titleSchema = Schema.toStandardSchemaV1(IncidentInput.fields.title);
const postmortemSchema = Schema.toStandardSchemaV1(
  Schema.Union([Schema.Literal(""), PostmortemUrl]),
);
const messageSchema = Schema.toStandardSchemaV1(IncidentUpdateInput.fields.message);

/** An incident's settings, with its first update when it is new. */
export type IncidentDraft = IncidentInput & { readonly update?: IncidentUpdateInput };

/** A new incident about `monitorIds`, investigating. */
export const newIncident = (monitorIds: ReadonlyArray<string>): NewIncident => ({
  title: "",
  impact: "minor",
  monitorIds,
  postmortemUrl: null,
  update: { state: "investigating", message: "" },
});

/** Picks one of the incident states; used by both forms that post an update. */
export function IncidentStatePicker(props: {
  readonly value: IncidentState;
  readonly onChange: (state: IncidentState) => void;
  readonly labelledBy: string;
}) {
  return (
    <ToggleGroup
      aria-labelledby={props.labelledBy}
      variant="outline"
      spacing={0}
      className="flex-wrap"
      value={[props.value]}
      onValueChange={([value]) => {
        // Pressing the chosen state again would leave none chosen.
        if (Schema.is(IncidentState)(value)) {
          props.onChange(value);
        }
      }}
    >
      {IncidentState.literals.map((state) => (
        <ToggleGroupItem key={state} value={state} className="px-3">
          {incidentStateLabel(state)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** The message of an update. */
export function IncidentMessageField(props: {
  readonly id: string;
  readonly value: string;
  readonly invalid: boolean;
  readonly onChange: (message: string) => void;
  readonly onBlur: () => void;
}) {
  return (
    <Field data-invalid={props.invalid}>
      <FieldLabel htmlFor={props.id}>{m.incident_message()}</FieldLabel>
      <Textarea
        id={props.id}
        rows={4}
        value={props.value}
        onBlur={props.onBlur}
        onChange={(event) => props.onChange(event.target.value)}
        aria-invalid={props.invalid}
      />
      {props.invalid ? (
        <FieldError>{m.incident_message_invalid()}</FieldError>
      ) : (
        <FieldDescription>{m.incident_message_description()}</FieldDescription>
      )}
    </Field>
  );
}

export function IncidentForm(props: {
  readonly initial: IncidentDraft;
  readonly monitors: ReadonlyArray<Monitor>;
  readonly submitLabel: string;
  /** Saves the incident; resolves `false` when saving failed and the form should stay. */
  readonly onSubmit: (draft: IncidentDraft) => Promise<boolean>;
  readonly children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const withUpdate = props.initial.update !== undefined;
  const form = useForm({
    defaultValues: {
      title: props.initial.title,
      impact: props.initial.impact,
      monitorIds: props.initial.monitorIds,
      postmortemUrl: props.initial.postmortemUrl ?? "",
      // Edited only for a new incident; an existing one's updates are posted on its page.
      update: props.initial.update ?? { state: "investigating", message: "" },
    },
    onSubmit: async ({ value }) => {
      const settings = Schema.decodeUnknownSync(IncidentInput)({
        ...value,
        postmortemUrl: value.postmortemUrl.trim() === "" ? null : value.postmortemUrl,
      });
      setFailed(
        !(await props.onSubmit(
          withUpdate
            ? { ...settings, update: Schema.decodeUnknownSync(IncidentUpdateInput)(value.update) }
            : settings,
        )),
      );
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
        <form.Field name="title" validators={{ onChange: titleSchema }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.incident_title()}</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
                autoFocus={withUpdate}
              />
              {field.state.meta.errors.length > 0 ? (
                <FieldError>{m.incident_title_invalid()}</FieldError>
              ) : (
                <FieldDescription>{m.incident_title_description()}</FieldDescription>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="impact">
          {(field) => (
            <Field>
              <FieldLabel id="incident-impact-label">{m.incident_impact()}</FieldLabel>
              <ToggleGroup
                aria-labelledby="incident-impact-label"
                variant="outline"
                spacing={0}
                value={[field.state.value]}
                onValueChange={([value]) => {
                  if (Schema.is(IncidentImpact)(value)) {
                    field.handleChange(value);
                  }
                }}
              >
                {IncidentImpact.literals.map((impact) => (
                  <ToggleGroupItem key={impact} value={impact} className="px-3">
                    {impactLabel(impact)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>{m.incident_impact_description()}</FieldDescription>
            </Field>
          )}
        </form.Field>

        {withUpdate && (
          <>
            <form.Field name="update.state">
              {(field) => (
                <Field>
                  <FieldLabel id="incident-state-label">{m.incident_state()}</FieldLabel>
                  <IncidentStatePicker
                    labelledBy="incident-state-label"
                    value={field.state.value}
                    onChange={(state) => field.handleChange(state)}
                  />
                </Field>
              )}
            </form.Field>
            <form.Field name="update.message" validators={{ onChange: messageSchema }}>
              {(field) => (
                <IncidentMessageField
                  id={field.name}
                  value={field.state.value}
                  invalid={field.state.meta.errors.length > 0}
                  onChange={(message) => field.handleChange(message)}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>
          </>
        )}

        <form.Field name="monitorIds">
          {(field) => (
            <FieldSet>
              <FieldLegend variant="label">{m.incident_monitors()}</FieldLegend>
              <FieldDescription>{m.incident_monitors_hint()}</FieldDescription>
              <MonitorPicker
                monitors={props.monitors}
                value={field.state.value}
                onChange={(ids) => field.handleChange(ids)}
              />
            </FieldSet>
          )}
        </form.Field>

        <form.Field name="postmortemUrl" validators={{ onChange: postmortemSchema }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.incident_postmortem()}</FieldLabel>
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
                <FieldError>{m.incident_postmortem_invalid()}</FieldError>
              ) : (
                <FieldDescription>{m.incident_postmortem_description()}</FieldDescription>
              )}
            </Field>
          )}
        </form.Field>
      </FieldGroup>

      {failed && <p className="text-sm text-destructive">{m.incident_save_failed()}</p>}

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

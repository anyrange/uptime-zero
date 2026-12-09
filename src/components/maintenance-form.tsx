// Scheduling maintenance: its title and description, when it is (once, or weekly in UTC), and its
// monitors. Fields are checked against the shared `MaintenanceInput` schema.
import { useForm } from "@tanstack/react-form";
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
import { InputGroup, InputGroupAddon, InputGroupInput } from "#/components/ui/input-group.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group.tsx";
import { MAX_MAINTENANCE_MINUTES, MaintenanceInput } from "#/contracts/maintenance.ts";
import type { Monitor } from "#/contracts/monitors.ts";
import { formatWeekday } from "#/lib/format.ts";
import { fromScheduleDraft, toScheduleDraft, WEEKDAYS } from "#/lib/maintenance.ts";
import { m } from "#/paraglide/messages.js";

const titleSchema = Schema.toStandardSchemaV1(MaintenanceInput.fields.title);
const descriptionSchema = Schema.toStandardSchemaV1(MaintenanceInput.fields.description);

export function MaintenanceForm(props: {
  readonly initial: MaintenanceInput;
  readonly monitors: ReadonlyArray<Monitor>;
  readonly submitLabel: string;
  /** Saves the window; resolves `false` when saving failed and the form should stay. */
  readonly onSubmit: (input: MaintenanceInput) => Promise<boolean>;
  readonly children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const form = useForm({
    defaultValues: {
      title: props.initial.title,
      description: props.initial.description,
      schedule: toScheduleDraft(props.initial.schedule, Date.now()),
      monitorIds: props.initial.monitorIds,
    },
    onSubmit: async ({ value }) => {
      const input = Schema.decodeUnknownSync(MaintenanceInput)({
        ...value,
        schedule: fromScheduleDraft(value.schedule),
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
        <form.Field name="title" validators={{ onChange: titleSchema }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.maintenance_title()}</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
                autoFocus
              />
              {field.state.meta.errors.length > 0 ? (
                <FieldError>{m.maintenance_title_invalid()}</FieldError>
              ) : (
                <FieldDescription>{m.maintenance_title_description()}</FieldDescription>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="description" validators={{ onChange: descriptionSchema }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.maintenance_description()}</FieldLabel>
              <Textarea
                id={field.name}
                rows={3}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
              />
              {field.state.meta.errors.length > 0 ? (
                <FieldError>{m.maintenance_description_invalid()}</FieldError>
              ) : (
                <FieldDescription>{m.maintenance_description_hint()}</FieldDescription>
              )}
            </Field>
          )}
        </form.Field>

        <form.Field name="schedule.type">
          {(field) => (
            <Field>
              <FieldLabel id="maintenance-repeats-label">{m.maintenance_repeats()}</FieldLabel>
              <ToggleGroup
                aria-labelledby="maintenance-repeats-label"
                variant="outline"
                spacing={0}
                value={[field.state.value]}
                onValueChange={([value]) => {
                  // Pressing the chosen kind again would leave none chosen.
                  if (value === "once" || value === "weekly") {
                    field.handleChange(value);
                  }
                }}
              >
                <ToggleGroupItem value="once" className="px-3">
                  {m.maintenance_once()}
                </ToggleGroupItem>
                <ToggleGroupItem value="weekly" className="px-3">
                  {m.maintenance_weekly()}
                </ToggleGroupItem>
              </ToggleGroup>
            </Field>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.values.schedule}>
          {(schedule) => {
            const invalid = fromScheduleDraft(schedule) === undefined;
            return schedule.type === "once" ? (
              <FieldSet data-invalid={invalid}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <form.Field name="schedule.startsAt">
                    {(field) => (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={field.name}>{m.maintenance_starts()}</FieldLabel>
                        <Input
                          id={field.name}
                          type="datetime-local"
                          className="font-mono"
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.target.value)}
                          aria-invalid={invalid}
                        />
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name="schedule.endsAt">
                    {(field) => (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={field.name}>{m.maintenance_ends()}</FieldLabel>
                        <Input
                          id={field.name}
                          type="datetime-local"
                          className="font-mono"
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.target.value)}
                          aria-invalid={invalid}
                        />
                      </Field>
                    )}
                  </form.Field>
                </div>
                {invalid ? (
                  <FieldError>{m.maintenance_once_invalid()}</FieldError>
                ) : (
                  <FieldDescription>{m.maintenance_once_description()}</FieldDescription>
                )}
              </FieldSet>
            ) : (
              <FieldSet data-invalid={invalid}>
                <form.Field name="schedule.days">
                  {(field) => (
                    <Field>
                      <FieldLabel id="maintenance-days-label">{m.maintenance_days()}</FieldLabel>
                      <ToggleGroup
                        aria-labelledby="maintenance-days-label"
                        variant="outline"
                        spacing={0}
                        multiple
                        className="flex-wrap"
                        value={field.state.value.map(String)}
                        onValueChange={(values) => field.handleChange(values.map(Number))}
                      >
                        {WEEKDAYS.map((day) => (
                          <ToggleGroupItem key={day} value={String(day)} className="px-3">
                            {formatWeekday(day)}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </Field>
                  )}
                </form.Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <form.Field name="schedule.startTime">
                    {(field) => (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={field.name}>{m.maintenance_start_time()}</FieldLabel>
                        <InputGroup>
                          <InputGroupInput
                            id={field.name}
                            type="time"
                            className="font-mono"
                            value={field.state.value}
                            onChange={(event) => field.handleChange(event.target.value)}
                            aria-invalid={invalid}
                          />
                          <InputGroupAddon align="inline-end" className="font-mono">
                            {m.maintenance_utc()}
                          </InputGroupAddon>
                        </InputGroup>
                      </Field>
                    )}
                  </form.Field>
                  <form.Field name="schedule.durationMinutes">
                    {(field) => (
                      <Field data-invalid={invalid}>
                        <FieldLabel htmlFor={field.name}>{m.maintenance_duration()}</FieldLabel>
                        <InputGroup>
                          <InputGroupInput
                            id={field.name}
                            type="number"
                            min={1}
                            max={MAX_MAINTENANCE_MINUTES}
                            className="font-mono"
                            value={Number.isNaN(field.state.value) ? "" : field.state.value}
                            onChange={(event) => field.handleChange(event.target.valueAsNumber)}
                            aria-invalid={invalid}
                          />
                          <InputGroupAddon align="inline-end" className="font-mono">
                            {m.maintenance_minutes()}
                          </InputGroupAddon>
                        </InputGroup>
                      </Field>
                    )}
                  </form.Field>
                </div>
                {invalid ? (
                  <FieldError>
                    {m.maintenance_weekly_invalid({ max: MAX_MAINTENANCE_MINUTES })}
                  </FieldError>
                ) : (
                  <FieldDescription>{m.maintenance_weekly_description()}</FieldDescription>
                )}
              </FieldSet>
            );
          }}
        </form.Subscribe>

        <form.Field name="monitorIds">
          {(field) => (
            <FieldSet>
              <FieldLegend variant="label">{m.maintenance_monitors()}</FieldLegend>
              <FieldDescription>{m.maintenance_monitors_hint()}</FieldDescription>
              <MonitorPicker
                monitors={props.monitors}
                value={field.state.value}
                onChange={(ids) => field.handleChange(ids)}
              />
            </FieldSet>
          )}
        </form.Field>
      </FieldGroup>

      {failed && <p className="text-sm text-destructive">{m.maintenance_save_failed()}</p>}

      <div className="flex items-center gap-2">
        <form.Subscribe
          selector={(state) =>
            [
              state.canSubmit && fromScheduleDraft(state.values.schedule) !== undefined,
              state.isSubmitting,
            ] as const
          }
        >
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

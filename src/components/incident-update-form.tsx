// Posting an update to an incident's timeline: the state it moves to, preset to the next one, and
// a message. Its page gives it a new key after each post, so it starts over from the new state.
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { IncidentMessageField, IncidentStatePicker } from "#/components/incident-form.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Field, FieldGroup, FieldLabel } from "#/components/ui/field.tsx";
import { IncidentUpdateInput, suggestedState } from "#/contracts/incidents.ts";
import type { IncidentState } from "#/contracts/incidents.ts";
import { m } from "#/paraglide/messages.js";

const messageSchema = Schema.toStandardSchemaV1(IncidentUpdateInput.fields.message);

export function IncidentUpdateForm(props: {
  readonly current: IncidentState;
  /** Posts the update; resolves `false` when posting failed and the form should keep it. */
  readonly onSubmit: (update: IncidentUpdateInput) => Promise<boolean>;
}) {
  const [failed, setFailed] = useState(false);
  const form = useForm({
    defaultValues: { state: suggestedState(props.current), message: "" },
    onSubmit: async ({ value }) => {
      setFailed(!(await props.onSubmit(Schema.decodeUnknownSync(IncidentUpdateInput)(value))));
    },
  });

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup className="gap-4">
        <form.Field name="state">
          {(field) => (
            <Field>
              <FieldLabel id="update-state-label">{m.incident_state()}</FieldLabel>
              <IncidentStatePicker
                labelledBy="update-state-label"
                value={field.state.value}
                onChange={(state) => field.handleChange(state)}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="message" validators={{ onChange: messageSchema }}>
          {(field) => (
            <IncidentMessageField
              id="update-message"
              value={field.state.value}
              invalid={field.state.meta.errors.length > 0}
              onChange={(message) => field.handleChange(message)}
              onBlur={field.handleBlur}
            />
          )}
        </form.Field>
      </FieldGroup>
      {failed && <p className="text-sm text-destructive">{m.incident_post_failed()}</p>}
      <div className="flex justify-end">
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit || isSubmitting}>
              {m.incident_post_update()}
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}

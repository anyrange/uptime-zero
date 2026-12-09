// Turning Cloudflare Access sign-in on or off, and naming the Access application that may sign the
// admin in. The password keeps working either way.
import { useAtomSet } from "@effect/atom-react";
import { useForm } from "@tanstack/react-form";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";
import { toast } from "sonner";

import {
  SettingsPanel,
  SettingsPanelFooter,
  SettingsRow,
  SettingsRowControl,
  SettingsRowDescription,
  SettingsRowText,
  SettingsRowTitle,
} from "#/components/settings-panel.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Switch } from "#/components/ui/switch.tsx";
import { AccessAudience, AccessTeamDomain } from "#/contracts/access.ts";
import type { CloudflareAccess } from "#/contracts/access.ts";
import { accessKeys, Api } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

const isTeamDomain = Schema.is(AccessTeamDomain);
const isAudience = Schema.is(AccessAudience);

/** A field rule that holds only while Access sign-in is switched on: off, the values are unused. */
const validIfEnabled =
  (isValid: (value: string) => boolean, message: () => string) =>
  ({
    value,
    fieldApi,
  }: {
    readonly value: string;
    readonly fieldApi: { readonly form: { getFieldValue: (name: "enabled") => boolean } };
  }) =>
    !fieldApi.form.getFieldValue("enabled") || isValid(value.trim()) ? undefined : message();

export function CloudflareAccessForm(props: { readonly initial: CloudflareAccess | null }) {
  const save = useAtomSet(Api.mutation("setCloudflareAccess"), { mode: "promiseExit" });
  const form = useForm({
    defaultValues: {
      enabled: props.initial !== null,
      teamDomain: props.initial?.teamDomain ?? "",
      aud: props.initial?.aud ?? "",
    },
    onSubmit: async ({ value, formApi }) => {
      const access = value.enabled
        ? { teamDomain: value.teamDomain.trim(), aud: value.aud.trim() }
        : null;
      const exit = await save({ payload: { access }, reactivityKeys: accessKeys });
      if (Exit.isFailure(exit)) {
        toast.error(m.action_failed());
        return;
      }
      formApi.reset({
        enabled: exit.value !== null,
        teamDomain: exit.value?.teamDomain ?? "",
        aud: exit.value?.aud ?? "",
      });
      toast.success(m.settings_saved());
    },
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <SettingsPanel>
        <form.Field name="enabled">
          {(field) => (
            <SettingsRow>
              <SettingsRowText>
                <SettingsRowTitle>
                  <label htmlFor={field.name}>{m.access_title()}</label>
                </SettingsRowTitle>
                <SettingsRowDescription>{m.access_description()}</SettingsRowDescription>
              </SettingsRowText>
              <SettingsRowControl>
                <Switch
                  id={field.name}
                  checked={field.state.value}
                  onCheckedChange={(checked) => field.handleChange(checked)}
                />
              </SettingsRowControl>
            </SettingsRow>
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.values.enabled}>
          {(enabled) =>
            enabled && (
              <div className="p-4">
                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  <form.Field
                    name="teamDomain"
                    validators={{
                      onBlur: validIfEnabled(isTeamDomain, m.access_team_domain_invalid),
                      onSubmit: validIfEnabled(isTeamDomain, m.access_team_domain_invalid),
                    }}
                  >
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0}>
                        <FieldLabel htmlFor={field.name}>{m.access_team_domain()}</FieldLabel>
                        <Input
                          id={field.name}
                          className="font-mono"
                          placeholder="myteam.cloudflareaccess.com"
                          autoComplete="off"
                          spellCheck={false}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                          aria-invalid={field.state.meta.errors.length > 0}
                        />
                        {field.state.meta.errors.length > 0 ? (
                          <FieldError>{m.access_team_domain_invalid()}</FieldError>
                        ) : (
                          <FieldDescription>{m.access_team_domain_description()}</FieldDescription>
                        )}
                      </Field>
                    )}
                  </form.Field>
                  <form.Field
                    name="aud"
                    validators={{
                      onBlur: validIfEnabled(isAudience, m.access_aud_invalid),
                      onSubmit: validIfEnabled(isAudience, m.access_aud_invalid),
                    }}
                  >
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0}>
                        <FieldLabel htmlFor={field.name}>{m.access_aud()}</FieldLabel>
                        <Input
                          id={field.name}
                          className="font-mono"
                          autoComplete="off"
                          spellCheck={false}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                          aria-invalid={field.state.meta.errors.length > 0}
                        />
                        {field.state.meta.errors.length > 0 ? (
                          <FieldError>{m.access_aud_invalid()}</FieldError>
                        ) : (
                          <FieldDescription>{m.access_aud_description()}</FieldDescription>
                        )}
                      </Field>
                    )}
                  </form.Field>
                </FieldGroup>
              </div>
            )
          }
        </form.Subscribe>
        <SettingsPanelFooter>
          <form.Subscribe selector={(state) => [state.isSubmitting, state.isDirty] as const}>
            {([isSubmitting, isDirty]) => (
              <Button type="submit" disabled={isSubmitting || !isDirty}>
                {m.save()}
              </Button>
            )}
          </form.Subscribe>
        </SettingsPanelFooter>
      </SettingsPanel>
    </form>
  );
}

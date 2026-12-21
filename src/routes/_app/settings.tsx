// Installation settings: how long history is kept, moving monitors in and out, sign-in (the
// password, Cloudflare Access and the session), and API tokens for tools and MCP clients.
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react";
import { DownloadSimpleIcon, GearIcon, SignOutIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";
import { useRef } from "react";
import { toast } from "sonner";

import { ApiEndpoints } from "#/components/api-endpoints.tsx";
import { ApiTokenList, CreateApiToken } from "#/components/api-tokens.tsx";
import { CloudflareAccessForm } from "#/components/cloudflare-access-form.tsx";
import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Section, SectionHeader, SectionHint, SectionTitle } from "#/components/section.tsx";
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
import { Field, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import {
  MAX_RETENTION_DAYS,
  MIN_RETENTION_DAYS,
  Settings as SettingsValue,
} from "#/contracts/settings.ts";
import { downloadMonitorExport, readMonitorExport, toMonitorExport } from "#/lib/monitor-export.ts";
import {
  Api,
  apiTokensAtom,
  cloudflareAccessAtom,
  monitorKeys,
  monitorsAtom,
  preload,
  sessionAtom,
  settingsAtom,
  settingsKeys,
} from "#/lib/rpc.ts";
import { signOut } from "#/lib/session.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/settings")({
  head: () => ({ meta: [{ title: m.nav_settings() }] }),
  staticData: { crumb: () => m.nav_settings(), crumbIcon: GearIcon },
  loader: () =>
    Promise.all([preload(settingsAtom), preload(cloudflareAccessAtom), preload(apiTokensAtom)]),
  component: Settings,
});

function Settings() {
  const result = useAtomValue(settingsAtom);
  return (
    <Page className="max-w-4xl">
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_settings()}</PageTitle>
          <PageDescription>{m.settings_description()}</PageDescription>
        </PageHeading>
      </PageHeader>
      <ResultView result={result}>{(settings) => <Retention initial={settings} />}</ResultView>
      <Data />
      <SignIn />
      <ApiAccess />
    </Page>
  );
}

const daysSchema = Schema.toStandardSchemaV1(SettingsValue.fields.checkRetentionDays);

function Retention(props: { readonly initial: SettingsValue }) {
  const update = useAtomSet(Api.mutation("updateSettings"), { mode: "promiseExit" });
  const form = useForm({
    defaultValues: props.initial,
    onSubmit: async ({ value, formApi }) => {
      const exit = await update({ payload: value, reactivityKeys: settingsKeys });
      if (Exit.isFailure(exit)) {
        toast.error(m.action_failed());
        return;
      }
      formApi.reset(exit.value);
      toast.success(m.settings_saved());
    },
  });

  // It uses `form` through `<form.Field>`, which the rule does not see.
  // oxlint-disable-next-line unicorn/consistent-function-scoping
  const days = (name: "checkRetentionDays" | "outageRetentionDays") => (
    <form.Field name={name} validators={{ onChange: daysSchema }}>
      {(field) => (
        <Field data-invalid={field.state.meta.errors.length > 0} className="w-40">
          <FieldLabel htmlFor={field.name} className="sr-only">
            {m.settings_days()}
          </FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id={field.name}
              type="number"
              min={MIN_RETENTION_DAYS}
              max={MAX_RETENTION_DAYS}
              className="w-24 font-mono"
              value={Number.isNaN(field.state.value) ? "" : field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.valueAsNumber)}
              aria-invalid={field.state.meta.errors.length > 0}
            />
            <span className="text-sm text-muted-foreground">{m.settings_days()}</span>
          </div>
          {field.state.meta.errors.length > 0 && (
            <FieldError>
              {m.settings_days_invalid({ min: MIN_RETENTION_DAYS, max: MAX_RETENTION_DAYS })}
            </FieldError>
          )}
        </Field>
      )}
    </form.Field>
  );

  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.settings_retention()}</SectionTitle>
      </SectionHeader>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <SettingsPanel>
          <SettingsRow>
            <SettingsRowText>
              <SettingsRowTitle>{m.settings_check_retention()}</SettingsRowTitle>
              <SettingsRowDescription>
                {m.settings_check_retention_description()}
              </SettingsRowDescription>
            </SettingsRowText>
            <SettingsRowControl>{days("checkRetentionDays")}</SettingsRowControl>
          </SettingsRow>
          <SettingsRow>
            <SettingsRowText>
              <SettingsRowTitle>{m.settings_outage_retention()}</SettingsRowTitle>
              <SettingsRowDescription>
                {m.settings_outage_retention_description()}
              </SettingsRowDescription>
            </SettingsRowText>
            <SettingsRowControl>{days("outageRetentionDays")}</SettingsRowControl>
          </SettingsRow>
          <SettingsPanelFooter>
            <form.Subscribe
              selector={(state) => [state.canSubmit, state.isSubmitting, state.isDirty] as const}
            >
              {([canSubmit, isSubmitting, isDirty]) => (
                <Button type="submit" disabled={!canSubmit || isSubmitting || !isDirty}>
                  {m.save()}
                </Button>
              )}
            </form.Subscribe>
          </SettingsPanelFooter>
        </SettingsPanel>
      </form>
    </Section>
  );
}

function Data() {
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []);
  const importMonitors = useAtomSet(Api.mutation("importMonitors"), { mode: "promiseExit" });
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.settings_data()}</SectionTitle>
      </SectionHeader>
      <SettingsPanel>
        <SettingsRow>
          <SettingsRowText>
            <SettingsRowTitle>{m.settings_export()}</SettingsRowTitle>
            <SettingsRowDescription>
              {m.settings_export_description({ count: monitors.length })}
            </SettingsRowDescription>
          </SettingsRowText>
          <SettingsRowControl>
            <Button
              variant="outline"
              disabled={monitors.length === 0}
              onClick={() =>
                downloadMonitorExport(
                  toMonitorExport(monitors.map((summary) => summary.monitor)),
                  new Date(),
                )
              }
            >
              <DownloadSimpleIcon />
              {m.settings_export_action()}
            </Button>
          </SettingsRowControl>
        </SettingsRow>
        <SettingsRow>
          <SettingsRowText>
            <SettingsRowTitle>{m.settings_import()}</SettingsRowTitle>
            <SettingsRowDescription>{m.settings_import_description()}</SettingsRowDescription>
          </SettingsRowText>
          <SettingsRowControl>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file === undefined) {
                  return;
                }
                const parsed = await readMonitorExport(file);
                if (parsed === undefined) {
                  toast.error(m.settings_import_invalid());
                  return;
                }
                const exit = await importMonitors({ payload: parsed, reactivityKeys: monitorKeys });
                if (Exit.isFailure(exit)) {
                  toast.error(m.action_failed());
                  return;
                }
                toast.success(m.settings_imported({ count: exit.value }));
              }}
            />
            <Button variant="outline" onClick={() => fileInput.current?.click()}>
              <UploadSimpleIcon />
              {m.settings_import_action()}
            </Button>
          </SettingsRowControl>
        </SettingsRow>
      </SettingsPanel>
    </Section>
  );
}

function SignIn() {
  const navigate = useNavigate();
  const refreshSession = useAtomRefresh(sessionAtom);
  const access = useAtomValue(cloudflareAccessAtom);
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.settings_sign_in()}</SectionTitle>
      </SectionHeader>
      <SettingsPanel>
        <SettingsRow>
          <SettingsRowText>
            <SettingsRowTitle>{m.settings_password()}</SettingsRowTitle>
            <SettingsRowDescription>{m.settings_password_description()}</SettingsRowDescription>
          </SettingsRowText>
          <SettingsRowControl>
            <code className="rounded-md bg-muted px-2 py-1 font-mono text-xs">ADMIN_PASSWORD</code>
          </SettingsRowControl>
        </SettingsRow>
        <SettingsRow>
          <SettingsRowText>
            <SettingsRowTitle>{m.sign_out()}</SettingsRowTitle>
            <SettingsRowDescription>{m.settings_sign_out_description()}</SettingsRowDescription>
          </SettingsRowText>
          <SettingsRowControl>
            <Button
              variant="outline"
              onClick={async () => {
                await signOut();
                refreshSession();
                await navigate({ to: "/login" });
              }}
            >
              <SignOutIcon />
              {m.sign_out()}
            </Button>
          </SettingsRowControl>
        </SettingsRow>
      </SettingsPanel>
      <ResultView result={access}>{(value) => <CloudflareAccessForm initial={value} />}</ResultView>
    </Section>
  );
}

function ApiAccess() {
  const tokens = useAtomValue(apiTokensAtom);
  return (
    <>
      <Section>
        <SectionHeader>
          <SectionTitle>{m.api_tokens()}</SectionTitle>
          <SectionHint>{m.api_tokens_hint()}</SectionHint>
          <CreateApiToken />
        </SectionHeader>
        <ResultView result={tokens}>{(list) => <ApiTokenList tokens={list} />}</ResultView>
      </Section>
      <Section>
        <SectionHeader>
          <SectionTitle>{m.api_endpoints()}</SectionTitle>
        </SectionHeader>
        <ApiEndpoints />
      </Section>
    </>
  );
}

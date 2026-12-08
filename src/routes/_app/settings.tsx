// Installation settings: how long history is kept, moving monitors in and out, and the session.
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react";
import { DownloadSimpleIcon, SignOutIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";
import { useRef } from "react";
import { toast } from "sonner";

import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Section, SectionHeader, SectionTitle } from "#/components/section.tsx";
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
  staticData: { crumb: () => m.nav_settings() },
  loader: () => preload(settingsAtom),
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
      <Account />
    </Page>
  );
}

/** A settings panel: bordered rows, each a label and description beside its control. */
function Panel(props: { readonly children: React.ReactNode }) {
  return <div className="divide-y overflow-hidden rounded-lg border">{props.children}</div>;
}

function Row(props: {
  readonly title: string;
  readonly description: string;
  readonly children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">{props.title}</h3>
        <p className="max-w-md text-sm text-muted-foreground">{props.description}</p>
      </div>
      <div className="shrink-0">{props.children}</div>
    </div>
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
  const days = (name: "checkRetentionDays" | "incidentRetentionDays") => (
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
        <Panel>
          <Row
            title={m.settings_check_retention()}
            description={m.settings_check_retention_description()}
          >
            {days("checkRetentionDays")}
          </Row>
          <Row
            title={m.settings_incident_retention()}
            description={m.settings_incident_retention_description()}
          >
            {days("incidentRetentionDays")}
          </Row>
          <div className="flex justify-end bg-card px-4 py-3">
            <form.Subscribe
              selector={(state) => [state.canSubmit, state.isSubmitting, state.isDirty] as const}
            >
              {([canSubmit, isSubmitting, isDirty]) => (
                <Button type="submit" disabled={!canSubmit || isSubmitting || !isDirty}>
                  {m.save()}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </Panel>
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
      <Panel>
        <Row
          title={m.settings_export()}
          description={m.settings_export_description({ count: monitors.length })}
        >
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
        </Row>
        <Row title={m.settings_import()} description={m.settings_import_description()}>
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
        </Row>
      </Panel>
    </Section>
  );
}

function Account() {
  const navigate = useNavigate();
  const refreshSession = useAtomRefresh(sessionAtom);
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.settings_account()}</SectionTitle>
      </SectionHeader>
      <Panel>
        <Row title={m.settings_password()} description={m.settings_password_description()}>
          <code className="rounded-md bg-muted px-2 py-1 font-mono text-xs">ADMIN_PASSWORD</code>
        </Row>
        <Row title={m.sign_out()} description={m.settings_sign_out_description()}>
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
        </Row>
      </Panel>
    </Section>
  );
}

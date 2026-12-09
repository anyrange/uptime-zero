// Declaring an incident, optionally about one monitor: "Declare incident" on a down monitor opens
// this page with it picked and a title that names it.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";

import { IncidentForm, newIncident } from "#/components/incident-form.tsx";
import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Api, incidentKeys, monitorsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/incidents/new")({
  validateSearch: Schema.toStandardSchemaV1(
    Schema.Struct({ monitor: Schema.optional(Schema.String) }),
  ),
  head: () => ({ meta: [{ title: m.incident_declare() }] }),
  staticData: { crumb: () => m.incident_declare() },
  component: NewIncident,
});

function NewIncident() {
  const { monitor: monitorId } = Route.useSearch();
  const navigate = useNavigate();
  const create = useAtomSet(Api.mutation("createIncident"), { mode: "promiseExit" });
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []).map(
    (summary) => summary.monitor,
  );
  const monitor = monitors.find((candidate) => candidate.id === monitorId);
  const initial = newIncident(monitor === undefined ? [] : [monitor.id]);

  return (
    <Page className="max-w-2xl">
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.incident_declare()}</PageTitle>
          <PageDescription>{m.incident_new_description()}</PageDescription>
        </PageHeading>
      </PageHeader>
      <IncidentForm
        initial={
          monitor === undefined
            ? initial
            : { ...initial, title: m.incident_default_title({ monitor: monitor.name }) }
        }
        monitors={monitors}
        submitLabel={m.incident_create()}
        onSubmit={async (draft) => {
          if (draft.update === undefined) {
            return false;
          }
          const exit = await create({
            payload: { ...draft, update: draft.update },
            reactivityKeys: incidentKeys,
          });
          if (Exit.isFailure(exit)) {
            return false;
          }
          await navigate({ to: "/incidents/$id", params: { id: exit.value.id } });
          return true;
        }}
      >
        <Button variant="ghost" nativeButton={false} render={<Link to="/incidents" />}>
          {m.cancel()}
        </Button>
      </IncidentForm>
    </Page>
  );
}

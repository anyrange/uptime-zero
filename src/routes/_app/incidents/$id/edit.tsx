// Editing an incident's title, impact, monitors and postmortem link. Updates are posted on its page.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { toast } from "sonner";

import { IncidentForm } from "#/components/incident-form.tsx";
import { Page, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Api, incidentAtom, incidentKeys, monitorsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/incidents/$id/edit")({
  staticData: { crumb: () => m.incident_edit() },
  component: EditIncident,
});

function EditIncident() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const result = useAtomValue(incidentAtom(id));
  const update = useAtomSet(Api.mutation("updateIncident"), { mode: "promiseExit" });
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []).map(
    (summary) => summary.monitor,
  );

  return (
    <Page className="max-w-2xl">
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.incident_edit()}</PageTitle>
        </PageHeading>
      </PageHeader>
      <ResultView result={result}>
        {({ title, impact, monitorIds, postmortemUrl }) => (
          <IncidentForm
            initial={{ title, impact, monitorIds, postmortemUrl }}
            monitors={monitors}
            submitLabel={m.save()}
            onSubmit={async (input) => {
              const exit = await update({
                payload: { id, ...input },
                reactivityKeys: incidentKeys,
              });
              if (Exit.isFailure(exit)) {
                return false;
              }
              toast.success(m.incident_saved());
              await navigate({ to: "/incidents/$id", params: { id } });
              return true;
            }}
          >
            <Button
              variant="ghost"
              nativeButton={false}
              render={<Link to="/incidents/$id" params={{ id }} />}
            >
              {m.cancel()}
            </Button>
          </IncidentForm>
        )}
      </ResultView>
    </Page>
  );
}

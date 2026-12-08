import { useAtomValue } from "@effect/atom-react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";

import { IncidentTable } from "#/components/incident-table.tsx";
import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { incidentsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/incidents")({
  head: () => ({ meta: [{ title: m.nav_incidents() }] }),
  staticData: { crumb: () => m.nav_incidents() },
  component: Incidents,
});

function Incidents() {
  const result = useAtomValue(incidentsAtom);
  useRefreshEvery(incidentsAtom);

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_incidents()}</PageTitle>
          <PageDescription>{m.incidents_description()}</PageDescription>
        </PageHeading>
      </PageHeader>
      <ResultView result={result}>
        {(incidents) =>
          incidents.length === 0 ? (
            <EmptyRow>
              <CheckCircleIcon className="text-success" />
              {m.incidents_empty_title()}
              <EmptyRowHint>{m.incidents_empty_description()}</EmptyRowHint>
            </EmptyRow>
          ) : (
            <IncidentTable incidents={incidents} showMonitor />
          )
        }
      </ResultView>
    </Page>
  );
}

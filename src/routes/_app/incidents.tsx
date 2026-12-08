import { useAtomValue } from "@effect/atom-react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";

import { IncidentTable } from "#/components/incident-table.tsx";
import { Page, PageHeader, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { incidentsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/incidents")({
  head: () => ({ meta: [{ title: m.nav_incidents() }] }),
  component: Incidents,
});

function Incidents() {
  const result = useAtomValue(incidentsAtom);
  useRefreshEvery(incidentsAtom);

  return (
    <Page>
      <PageHeader>
        <PageTitle>{m.nav_incidents()}</PageTitle>
      </PageHeader>
      <ResultView result={result}>
        {(incidents) =>
          incidents.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CheckCircleIcon />
                </EmptyMedia>
                <EmptyTitle>{m.incidents_empty_title()}</EmptyTitle>
                <EmptyDescription>{m.incidents_empty_description()}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <IncidentTable incidents={incidents} showMonitor />
          )
        }
      </ResultView>
    </Page>
  );
}

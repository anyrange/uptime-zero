// Every incident, newest first: what it is, where it stands, what it affects and for how long.
import { useAtomValue } from "@effect/atom-react";
import { MegaphoneIcon, PlusIcon } from "@phosphor-icons/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { impactLabel, IncidentStateBadge } from "#/components/incident-status.tsx";
import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDateTime, formatDuration, formatList } from "#/lib/format.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { incidentsAtom, monitorsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/incidents/")({
  head: () => ({ meta: [{ title: m.nav_incidents() }] }),
  component: Incidents,
});

function Incidents() {
  const result = useAtomValue(incidentsAtom);
  useRefreshEvery(incidentsAtom);
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []);
  const names = new Map(monitors.map(({ monitor }) => [monitor.id, monitor.name]));

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_incidents()}</PageTitle>
          <PageDescription>{m.incidents_description()}</PageDescription>
        </PageHeading>
        <PageActions>
          <Button nativeButton={false} render={<Link to="/incidents/new" />}>
            <PlusIcon />
            {m.incident_declare()}
          </Button>
        </PageActions>
      </PageHeader>
      <ResultView result={result}>
        {(incidents) =>
          incidents.length === 0 ? (
            <EmptyRow>
              <MegaphoneIcon className="text-muted-foreground" />
              {m.incidents_empty_title()}
              <EmptyRowHint>{m.incidents_empty_description()}</EmptyRowHint>
            </EmptyRow>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader className="bg-card">
                  <TableRow>
                    <TableHead className="pl-4">{m.incident_title()}</TableHead>
                    <TableHead>{m.incident_state()}</TableHead>
                    <TableHead>{m.incident_impact()}</TableHead>
                    <TableHead>{m.incident_monitors()}</TableHead>
                    <TableHead>{m.outage_started()}</TableHead>
                    <TableHead className="pr-4 text-right">{m.outage_duration()}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {incidents.map((incident) => (
                    <TableRow key={incident.id}>
                      <TableCell className="max-w-72 truncate pl-4 font-medium">
                        <Link
                          to="/incidents/$id"
                          params={{ id: incident.id }}
                          className="hover:underline"
                        >
                          {incident.title}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <IncidentStateBadge incident={incident} />
                      </TableCell>
                      <TableCell>{impactLabel(incident.impact)}</TableCell>
                      <TableCell className="max-w-56 truncate text-muted-foreground">
                        {formatList(incident.monitorIds.flatMap((id) => names.get(id) ?? []))}
                      </TableCell>
                      <TableCell className="font-mono tabular-nums">
                        {formatDateTime(incident.startedAt)}
                      </TableCell>
                      <TableCell className="pr-4 text-right font-mono tabular-nums">
                        {incident.resolvedAt === null
                          ? m.outage_ongoing()
                          : formatDuration(incident.resolvedAt - incident.startedAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        }
      </ResultView>
    </Page>
  );
}

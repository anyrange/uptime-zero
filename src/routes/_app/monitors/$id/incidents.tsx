import { useAtomValue } from "@effect/atom-react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";

import { IncidentTable } from "#/components/incident-table.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import { monitorAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id/incidents")({
  staticData: { crumb: () => m.monitor_tab_incidents() },
  component: MonitorIncidents,
});

function MonitorIncidents() {
  const { id } = Route.useParams();
  const result = useAtomValue(monitorAtom(id));
  return (
    <ResultView result={result}>
      {({ incidents }) =>
        incidents.length === 0 ? (
          <EmptyRow>
            <CheckCircleIcon className="text-success" />
            {m.incidents_empty_title()}
            <EmptyRowHint>{m.incidents_empty_description()}</EmptyRowHint>
          </EmptyRow>
        ) : (
          <IncidentTable incidents={incidents} showMonitor={false} />
        )
      }
    </ResultView>
  );
}

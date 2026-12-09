import { useAtomValue } from "@effect/atom-react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";

import { OutageTable } from "#/components/outage-table.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import { monitorAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id/outages")({
  staticData: { crumb: () => m.monitor_tab_outages() },
  component: MonitorOutages,
});

function MonitorOutages() {
  const { id } = Route.useParams();
  const result = useAtomValue(monitorAtom(id));
  return (
    <ResultView result={result}>
      {({ outages }) =>
        outages.length === 0 ? (
          <EmptyRow>
            <CheckCircleIcon className="text-success" />
            {m.outages_empty_title()}
            <EmptyRowHint>{m.outages_empty_description()}</EmptyRowHint>
          </EmptyRow>
        ) : (
          <OutageTable outages={outages} showMonitor={false} />
        )
      }
    </ResultView>
  );
}

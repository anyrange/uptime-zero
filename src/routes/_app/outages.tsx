import { useAtomValue } from "@effect/atom-react";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";

import { OutageTable } from "#/components/outage-table.tsx";
import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { outagesAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/outages")({
  head: () => ({ meta: [{ title: m.nav_outages() }] }),
  staticData: { crumb: () => m.nav_outages(), crumbIcon: WarningIcon },
  component: Outages,
});

function Outages() {
  const result = useAtomValue(outagesAtom);
  useRefreshEvery(outagesAtom);

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_outages()}</PageTitle>
          <PageDescription>{m.outages_description()}</PageDescription>
        </PageHeading>
      </PageHeader>
      <ResultView result={result}>
        {(outages) =>
          outages.length === 0 ? (
            <EmptyRow>
              <CheckCircleIcon className="text-success" />
              {m.outages_empty_title()}
              <EmptyRowHint>{m.outages_empty_description()}</EmptyRowHint>
            </EmptyRow>
          ) : (
            <OutageTable outages={outages} showMonitor />
          )
        }
      </ResultView>
    </Page>
  );
}

// Every monitor, filterable by name or URL, with the counts per state above.
import { useAtomValue } from "@effect/atom-react";
import { MagnifyingGlassIcon, PlusIcon, PulseIcon } from "@phosphor-icons/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { MonitorsTable } from "#/components/monitors-table.tsx";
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
import { Stat, StatLabel, StatStrip, StatValue } from "#/components/stat-strip.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "#/components/ui/input-group.tsx";
import type { MonitorSummary } from "#/contracts/monitors.ts";
import { monitorTarget } from "#/lib/monitor-target.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { monitorsAtom } from "#/lib/rpc.ts";
import { countByStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/")({
  head: () => ({ meta: [{ title: m.nav_monitors() }] }),
  component: Monitors,
});

function Monitors() {
  const result = useAtomValue(monitorsAtom);
  useRefreshEvery(monitorsAtom);

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_monitors()}</PageTitle>
          <PageDescription>{m.monitors_description()}</PageDescription>
        </PageHeading>
        <PageActions>
          <Button nativeButton={false} render={<Link to="/monitors/new" />}>
            <PlusIcon />
            {m.monitor_new()}
          </Button>
        </PageActions>
      </PageHeader>
      <ResultView result={result}>
        {(summaries) =>
          summaries.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PulseIcon />
                </EmptyMedia>
                <EmptyTitle>{m.monitors_empty_title()}</EmptyTitle>
                <EmptyDescription>{m.monitors_empty_description()}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button nativeButton={false} render={<Link to="/monitors/new" />}>
                  {m.monitor_new()}
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <MonitorsContent summaries={summaries} />
          )
        }
      </ResultView>
    </Page>
  );
}

function MonitorsContent(props: { readonly summaries: ReadonlyArray<MonitorSummary> }) {
  const [filter, setFilter] = useState("");
  const counts = countByStatus(props.summaries.map((summary) => summary.monitor));
  const query = filter.trim().toLowerCase();
  const shown = props.summaries.filter(
    ({ monitor }) =>
      monitor.name.toLowerCase().includes(query) ||
      monitorTarget(monitor).toLowerCase().includes(query),
  );

  return (
    <>
      <StatStrip>
        <Stat>
          <StatLabel>
            <span className="size-2 rounded-full bg-success" />
            {m.status_up()}
          </StatLabel>
          <StatValue>{counts.up}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>
            <span className="size-2 rounded-full bg-warning" />
            {m.status_degraded()}
          </StatLabel>
          <StatValue>{counts.degraded}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>
            <span className="size-2 rounded-full bg-destructive" />
            {m.status_down()}
          </StatLabel>
          <StatValue>{counts.down}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>
            <span className="size-2 rounded-full bg-muted-foreground/50" />
            {m.status_pending()}
          </StatLabel>
          <StatValue>{counts.pending}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>
            <span className="size-2 rounded-full bg-warning" />
            {m.status_paused()}
          </StatLabel>
          <StatValue>{counts.paused}</StatValue>
        </Stat>
      </StatStrip>

      <div className="flex flex-col gap-3">
        <InputGroup className="max-w-xs">
          <InputGroupAddon>
            <MagnifyingGlassIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={m.monitors_filter()}
            aria-label={m.monitors_filter()}
          />
        </InputGroup>
        {shown.length === 0 ? (
          <EmptyRow>
            <MagnifyingGlassIcon className="text-muted-foreground" />
            {m.monitors_filter_empty_title()}
            <EmptyRowHint>{m.monitors_filter_empty_description()}</EmptyRowHint>
          </EmptyRow>
        ) : (
          <MonitorsTable summaries={shown} now={Date.now()} />
        )}
      </div>
    </>
  );
}

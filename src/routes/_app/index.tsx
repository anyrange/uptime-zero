// The overview: what needs attention now (open outages), how everything is doing, and what
// was resolved this week.
import { useAtomValue } from "@effect/atom-react";
import {
  CheckCircleIcon,
  ClockIcon,
  PlusIcon,
  PulseIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { MonitorsTable } from "#/components/monitors-table.tsx";
import { OutageList } from "#/components/outage-list.tsx";
import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import {
  EmptyRow,
  EmptyRowHint,
  Section,
  SectionCount,
  SectionHeader,
  SectionHint,
  SectionTitle,
} from "#/components/section.tsx";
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
import type { MonitorSummary, Outage } from "#/contracts/monitors.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { monitorsAtom, outagesAtom } from "#/lib/rpc.ts";
import { countByStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

const WEEK = 7 * 86_400_000;

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: m.nav_overview() }] }),
  staticData: { crumb: () => m.nav_overview(), crumbIcon: SquaresFourIcon },
  component: Overview,
});

function Overview() {
  const monitors = useAtomValue(monitorsAtom);
  useRefreshEvery(monitorsAtom);
  useRefreshEvery(outagesAtom);
  // Outages only add to the overview: monitors decide whether it can show at all.
  const outages = AsyncResult.getOrElse(useAtomValue(outagesAtom), () => []);

  return (
    <Page>
      <ResultView result={monitors}>
        {(summaries) => <OverviewContent summaries={summaries} outages={outages} />}
      </ResultView>
    </Page>
  );
}

function OverviewContent(props: {
  readonly summaries: ReadonlyArray<MonitorSummary>;
  readonly outages: ReadonlyArray<Outage>;
}) {
  const now = Date.now();
  const counts = countByStatus(props.summaries.map((summary) => summary.monitor));
  const open = props.outages.filter((outage) => outage.resolvedAt === null);
  const resolved = props.outages.filter(
    (outage) => outage.resolvedAt !== null && outage.resolvedAt >= now - WEEK,
  );

  return (
    <>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_overview()}</PageTitle>
          <PageDescription>
            {counts.down === 0
              ? m.overview_all_clear()
              : m.overview_some_down({ count: counts.down })}
          </PageDescription>
        </PageHeading>
        <PageActions>
          <Button nativeButton={false} render={<Link to="/monitors/new" />}>
            <PlusIcon />
            {m.monitor_new()}
          </Button>
        </PageActions>
      </PageHeader>

      {props.summaries.length === 0 ? (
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
                <span className="size-2 rounded-full bg-warning" />
                {m.status_paused()}
              </StatLabel>
              <StatValue>{counts.paused}</StatValue>
            </Stat>
            <Stat>
              <StatLabel>{m.overview_open_outages()}</StatLabel>
              <StatValue>{open.length}</StatValue>
            </Stat>
          </StatStrip>

          <Section>
            <SectionHeader>
              <SectionTitle>{m.overview_open()}</SectionTitle>
              <SectionCount>{open.length}</SectionCount>
              <SectionHint>{m.overview_open_hint()}</SectionHint>
            </SectionHeader>
            {open.length === 0 ? (
              <EmptyRow>
                <CheckCircleIcon className="text-success" />
                {m.overview_open_empty_title()}
                <EmptyRowHint>{m.overview_open_empty_description()}</EmptyRowHint>
              </EmptyRow>
            ) : (
              <OutageList outages={open} now={now} />
            )}
          </Section>

          <Section>
            <SectionHeader>
              <SectionTitle>{m.nav_monitors()}</SectionTitle>
              <SectionCount>{props.summaries.length}</SectionCount>
            </SectionHeader>
            <MonitorsTable summaries={props.summaries} now={now} />
          </Section>

          <Section>
            <SectionHeader>
              <SectionTitle>{m.overview_resolved()}</SectionTitle>
              <SectionCount>{resolved.length}</SectionCount>
              <SectionHint>{m.overview_resolved_hint()}</SectionHint>
            </SectionHeader>
            {resolved.length === 0 ? (
              <EmptyRow>
                <ClockIcon className="text-muted-foreground" />
                {m.overview_resolved_empty_title()}
                <EmptyRowHint>{m.overview_resolved_empty_description()}</EmptyRowHint>
              </EmptyRow>
            ) : (
              <OutageList outages={resolved} now={now} />
            )}
          </Section>
        </>
      )}
    </>
  );
}

// The dashboard: every monitor with its state, its latest checks and its uptime today.
import { useAtomValue } from "@effect/atom-react";
import { PlusIcon, PulseIcon } from "@phosphor-icons/react";
import { createFileRoute, Link } from "@tanstack/react-router";

import { CheckBars } from "#/components/check-bars.tsx";
import { displayStatus, StatusDot } from "#/components/monitor-status.tsx";
import { Page, PageActions, PageHeader, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatLatency, formatPercent } from "#/lib/format.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { monitorsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: m.nav_monitors() }] }),
  component: Dashboard,
});

function Dashboard() {
  const result = useAtomValue(monitorsAtom);
  useRefreshEvery(monitorsAtom);

  return (
    <Page>
      <PageHeader>
        <PageTitle>{m.nav_monitors()}</PageTitle>
        <PageActions>
          <Button render={<Link to="/monitors/new" />}>
            <PlusIcon />
            {m.monitor_new()}
          </Button>
        </PageActions>
      </PageHeader>
      <ResultView result={result}>
        {(summaries) =>
          summaries.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PulseIcon />
                </EmptyMedia>
                <EmptyTitle>{m.monitors_empty_title()}</EmptyTitle>
                <EmptyDescription>{m.monitors_empty_description()}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button render={<Link to="/monitors/new" />}>{m.monitor_new()}</Button>
              </EmptyContent>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{m.monitor_name()}</TableHead>
                  <TableHead className="w-2/5">{m.monitors_recent_checks()}</TableHead>
                  <TableHead className="text-right">{m.monitors_uptime_24h()}</TableHead>
                  <TableHead className="text-right">{m.monitors_latency()}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summaries.map(({ monitor, uptime24h, recentChecks }) => (
                  <TableRow key={monitor.id}>
                    <TableCell>
                      <Link
                        to="/monitors/$id"
                        params={{ id: monitor.id }}
                        className="flex items-center gap-3 font-medium hover:underline"
                      >
                        <StatusDot status={displayStatus(monitor)} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate">{monitor.name}</span>
                          <span className="truncate text-xs font-normal text-muted-foreground">
                            {monitor.url}
                          </span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <CheckBars checks={recentChecks} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {uptime24h === null ? "–" : formatPercent(uptime24h)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {monitor.lastLatencyMs === null ? "–" : formatLatency(monitor.lastLatencyMs)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        }
      </ResultView>
    </Page>
  );
}

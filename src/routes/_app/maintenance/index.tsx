// Maintenance windows: those going on or coming up, then those that ended.
import { useAtomValue } from "@effect/atom-react";
import { CalendarBlankIcon, PlusIcon } from "@phosphor-icons/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "cn";
import * as AsyncResult from "effect/reactivity/AsyncResult";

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
  SectionTitle,
} from "#/components/section.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import type { MaintenanceWindow } from "#/contracts/maintenance.ts";
import { formatDateTimeRange, formatList } from "#/lib/format.ts";
import { maintenancePhase, scheduleLabel } from "#/lib/maintenance.ts";
import type { MaintenancePhase } from "#/lib/maintenance.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { maintenanceAtom, monitorsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/maintenance/")({
  head: () => ({ meta: [{ title: m.nav_maintenance() }] }),
  component: MaintenanceList,
});

function MaintenanceList() {
  const result = useAtomValue(maintenanceAtom);
  useRefreshEvery(maintenanceAtom);

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_maintenance()}</PageTitle>
          <PageDescription>{m.maintenance_page_description()}</PageDescription>
        </PageHeading>
        <PageActions>
          <Button nativeButton={false} render={<Link to="/maintenance/new" />}>
            <PlusIcon />
            {m.maintenance_new()}
          </Button>
        </PageActions>
      </PageHeader>
      <ResultView result={result}>
        {(windows) => {
          const now = Date.now();
          const current = windows
            .filter((window) => maintenancePhase(window, now) !== "ended")
            .sort((a, b) => (a.next?.startsAt ?? 0) - (b.next?.startsAt ?? 0));
          const past = windows.filter((window) => maintenancePhase(window, now) === "ended");
          return (
            <>
              <Section>
                <SectionHeader>
                  <SectionTitle>{m.maintenance_upcoming()}</SectionTitle>
                  <SectionCount>{current.length}</SectionCount>
                </SectionHeader>
                {current.length === 0 ? (
                  <EmptyRow>
                    <CalendarBlankIcon className="text-muted-foreground" />
                    {m.maintenance_empty_title()}
                    <EmptyRowHint>{m.maintenance_empty_description()}</EmptyRowHint>
                  </EmptyRow>
                ) : (
                  <WindowTable windows={current} now={now} />
                )}
              </Section>
              {past.length > 0 && (
                <Section>
                  <SectionHeader>
                    <SectionTitle>{m.maintenance_past()}</SectionTitle>
                    <SectionCount>{past.length}</SectionCount>
                  </SectionHeader>
                  <WindowTable windows={past} now={now} />
                </Section>
              )}
            </>
          );
        }}
      </ResultView>
    </Page>
  );
}

const phaseLabel = (phase: MaintenancePhase) =>
  ({
    active: m.maintenance_active(),
    upcoming: m.maintenance_scheduled(),
    ended: m.maintenance_ended(),
  })[phase];

function WindowTable(props: {
  readonly windows: ReadonlyArray<MaintenanceWindow>;
  readonly now: number;
}) {
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []);
  const names = new Map(monitors.map(({ monitor }) => [monitor.id, monitor.name]));
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-card">
          <TableRow>
            <TableHead className="pl-4">{m.maintenance_title()}</TableHead>
            <TableHead>{m.maintenance_when()}</TableHead>
            <TableHead>{m.maintenance_monitors()}</TableHead>
            <TableHead className="pr-4 text-right">{m.maintenance_status()}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.windows.map((window) => {
            const phase = maintenancePhase(window, props.now);
            return (
              <TableRow key={window.id}>
                <TableCell className="max-w-64 truncate pl-4 font-medium">
                  <Link
                    to="/maintenance/$id"
                    params={{ id: window.id }}
                    className="hover:underline"
                  >
                    {window.title}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-sm">
                  <div className="flex flex-col">
                    <span>{scheduleLabel(window.schedule)}</span>
                    {window.schedule.type === "weekly" && window.next !== null && (
                      <span className="text-xs text-muted-foreground">
                        {m.maintenance_next({
                          time: formatDateTimeRange(window.next.startsAt, window.next.endsAt),
                        })}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="max-w-56 truncate text-muted-foreground">
                  {formatList(window.monitorIds.flatMap((id) => names.get(id) ?? []))}
                </TableCell>
                <TableCell className="pr-4 text-right">
                  <Badge variant="outline">
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        phase === "active" ? "bg-maintenance" : "bg-muted-foreground/50",
                      )}
                    />
                    {phaseLabel(phase)}
                  </Badge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

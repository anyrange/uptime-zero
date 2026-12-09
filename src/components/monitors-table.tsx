// Monitors with their state, latest checks, uptime and latency: the dashboard's main list.
import { Link } from "@tanstack/react-router";

import { CheckBars } from "#/components/check-bars.tsx";
import { StatusDot } from "#/components/monitor-status.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import type { MonitorSummary } from "#/contracts/monitors.ts";
import { formatLatency, formatPercent, formatRelative } from "#/lib/format.ts";
import { monitorTarget } from "#/lib/monitor-target.ts";
import { displayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

/** The list API returns up to this many checks per monitor (`RECENT_CHECKS` on the server). */
const RECENT_CHECKS = 30;

export function MonitorsTable(props: {
  readonly summaries: ReadonlyArray<MonitorSummary>;
  /** Captured once per render, so every relative time agrees. */
  readonly now: number;
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-card">
          <TableRow>
            <TableHead className="w-64 pl-4">{m.monitor_name()}</TableHead>
            <TableHead className="hidden w-2/5 md:table-cell">
              {m.monitors_recent_checks()}
            </TableHead>
            <TableHead className="text-right">{m.monitors_uptime_7d()}</TableHead>
            <TableHead className="hidden text-right sm:table-cell">
              {m.monitors_latency()}
            </TableHead>
            <TableHead className="hidden pr-4 text-right lg:table-cell">
              {m.monitors_last_checked()}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.summaries.map(({ monitor, uptime7d, recentChecks }) => (
            <TableRow key={monitor.id}>
              <TableCell className="max-w-64 pl-4">
                <Link
                  to="/monitors/$id"
                  params={{ id: monitor.id }}
                  className="flex items-center gap-3 hover:underline"
                >
                  <StatusDot status={displayStatus(monitor)} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{monitor.name}</span>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {monitorTarget(monitor)}
                    </span>
                  </span>
                </Link>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <CheckBars checks={recentChecks} slots={RECENT_CHECKS} />
              </TableCell>
              <TableCell className="text-right font-mono tabular-nums">
                {uptime7d === null ? "–" : formatPercent(uptime7d)}
              </TableCell>
              <TableCell className="hidden text-right font-mono tabular-nums sm:table-cell">
                {monitor.lastLatencyMs === null ? "–" : formatLatency(monitor.lastLatencyMs)}
              </TableCell>
              <TableCell className="hidden pr-4 text-right font-mono text-muted-foreground tabular-nums lg:table-cell">
                {monitor.lastCheckedAt === null
                  ? "–"
                  : formatRelative(monitor.lastCheckedAt, props.now)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

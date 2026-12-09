// A monitor's latest checks, newest first, with what each one saw. A heartbeat's are its pings and
// missed pings, which have no status code or response time.
import { useAtomValue } from "@effect/atom-react";
import { createFileRoute, useParams } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { StatusDot, statusLabel } from "#/components/monitor-status.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDateTime, formatLatency } from "#/lib/format.ts";
import { monitorAtom } from "#/lib/rpc.ts";
import { checkStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id/checks")({
  staticData: { crumb: ChecksCrumb },
  component: MonitorChecks,
});

/** "Pings" for a heartbeat, like its tab. */
function ChecksCrumb(): string {
  const { id } = useParams({ from: "/_app/monitors/$id/checks" });
  const result = useAtomValue(monitorAtom(id));
  return AsyncResult.isSuccess(result) && result.value.monitor.config.type === "heartbeat"
    ? m.monitor_tab_pings()
    : m.monitor_tab_checks();
}

function MonitorChecks() {
  const { id } = Route.useParams();
  const result = useAtomValue(monitorAtom(id));
  return (
    <ResultView result={result}>
      {({ monitor, checks }) => {
        // HTTP and TCP checks have a latency; only HTTP ones a status code.
        const probed = monitor.config.type !== "heartbeat";
        const http = monitor.config.type === "http";
        return checks.length === 0 ? (
          <EmptyRow>
            {probed ? m.monitor_never_checked() : m.heartbeat_never_pinged()}
            <EmptyRowHint>
              {probed ? m.monitor_never_checked_description() : m.heartbeat_no_pings_description()}
            </EmptyRowHint>
          </EmptyRow>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader className="bg-card">
                <TableRow>
                  <TableHead className="pl-4">{m.check_time()}</TableHead>
                  <TableHead>{m.check_result()}</TableHead>
                  {http && <TableHead className="text-right">{m.check_status_code()}</TableHead>}
                  {probed && <TableHead className="text-right">{m.monitors_latency()}</TableHead>}
                  <TableHead className="hidden pr-4 md:table-cell">{m.check_error()}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="font-mono">
                {checks.map((check) => (
                  <TableRow key={check.checkedAt}>
                    <TableCell className="pl-4 tabular-nums">
                      {formatDateTime(check.checkedAt)}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <StatusDot status={checkStatus(check)} className="size-2" />
                        {statusLabel(checkStatus(check))}
                      </span>
                    </TableCell>
                    {http && (
                      <TableCell className="text-right tabular-nums">
                        {check.statusCode ?? "–"}
                      </TableCell>
                    )}
                    {probed && (
                      <TableCell className="text-right tabular-nums">
                        {check.latencyMs === null ? "–" : formatLatency(check.latencyMs)}
                      </TableCell>
                    )}
                    <TableCell className="hidden max-w-80 truncate pr-4 text-muted-foreground md:table-cell">
                      {check.error ?? ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
      }}
    </ResultView>
  );
}

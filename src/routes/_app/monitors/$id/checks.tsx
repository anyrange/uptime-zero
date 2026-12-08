// A monitor's latest checks, newest first, with what each one saw.
import { useAtomValue } from "@effect/atom-react";
import { createFileRoute } from "@tanstack/react-router";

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
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id/checks")({
  staticData: { crumb: () => m.monitor_tab_checks() },
  component: MonitorChecks,
});

function MonitorChecks() {
  const { id } = Route.useParams();
  const result = useAtomValue(monitorAtom(id));
  return (
    <ResultView result={result}>
      {({ checks }) =>
        checks.length === 0 ? (
          <EmptyRow>
            {m.monitor_never_checked()}
            <EmptyRowHint>{m.monitor_never_checked_description()}</EmptyRowHint>
          </EmptyRow>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader className="bg-card">
                <TableRow>
                  <TableHead className="pl-4">{m.check_time()}</TableHead>
                  <TableHead>{m.check_result()}</TableHead>
                  <TableHead className="text-right">{m.check_status_code()}</TableHead>
                  <TableHead className="text-right">{m.monitors_latency()}</TableHead>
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
                        <span
                          className={
                            check.ok
                              ? "size-2 rounded-full bg-success"
                              : "size-2 rounded-full bg-destructive"
                          }
                        />
                        {check.ok ? m.status_up() : m.status_down()}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {check.statusCode ?? "–"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {check.latencyMs === null ? "–" : formatLatency(check.latencyMs)}
                    </TableCell>
                    <TableCell className="hidden max-w-80 truncate pr-4 text-muted-foreground md:table-cell">
                      {check.error ?? ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      }
    </ResultView>
  );
}

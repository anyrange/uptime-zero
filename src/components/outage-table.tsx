// Outages, newest first, in a bordered panel. Open ones show as ongoing.
import { Link } from "@tanstack/react-router";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import type { Outage } from "#/contracts/monitors.ts";
import { formatDateTime, formatDuration } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

export function OutageTable(props: {
  readonly outages: ReadonlyArray<Outage>;
  /** Off on a monitor's own page, where the name would repeat on every row. */
  readonly showMonitor: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-card">
          <TableRow>
            {props.showMonitor && <TableHead className="pl-4">{m.outage_monitor()}</TableHead>}
            <TableHead className={props.showMonitor ? undefined : "pl-4"}>
              {m.outage_cause()}
            </TableHead>
            <TableHead>{m.outage_started()}</TableHead>
            <TableHead className="pr-4 text-right">{m.outage_duration()}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.outages.map((outage) => (
            <TableRow key={outage.id}>
              {props.showMonitor && (
                <TableCell className="pl-4">
                  <Link
                    to="/monitors/$id"
                    params={{ id: outage.monitorId }}
                    className="flex items-center gap-2 font-medium hover:underline"
                  >
                    <span
                      className={
                        outage.resolvedAt === null
                          ? "size-2 shrink-0 rounded-full bg-destructive"
                          : "size-2 shrink-0 rounded-full bg-success"
                      }
                    />
                    {outage.monitorName}
                  </Link>
                </TableCell>
              )}
              <TableCell
                className={
                  props.showMonitor
                    ? "max-w-80 truncate text-muted-foreground"
                    : "max-w-80 truncate pl-4 text-muted-foreground"
                }
              >
                {outage.cause}
              </TableCell>
              <TableCell className="font-mono tabular-nums">
                {formatDateTime(outage.startedAt)}
              </TableCell>
              <TableCell className="pr-4 text-right font-mono tabular-nums">
                {outage.resolvedAt === null ? (
                  <span className="text-destructive">{m.outage_ongoing()}</span>
                ) : (
                  formatDuration(outage.resolvedAt - outage.startedAt)
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

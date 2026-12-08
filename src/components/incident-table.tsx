// Incidents, newest first, in a bordered panel. Open ones show as ongoing.
import { Link } from "@tanstack/react-router";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import type { Incident } from "#/contracts/monitors.ts";
import { formatDateTime, formatDuration } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

export function IncidentTable(props: {
  readonly incidents: ReadonlyArray<Incident>;
  /** Off on a monitor's own page, where the name would repeat on every row. */
  readonly showMonitor: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-card">
          <TableRow>
            {props.showMonitor && <TableHead className="pl-4">{m.incident_monitor()}</TableHead>}
            <TableHead className={props.showMonitor ? undefined : "pl-4"}>
              {m.incident_cause()}
            </TableHead>
            <TableHead>{m.incident_started()}</TableHead>
            <TableHead className="pr-4 text-right">{m.incident_duration()}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.incidents.map((incident) => (
            <TableRow key={incident.id}>
              {props.showMonitor && (
                <TableCell className="pl-4">
                  <Link
                    to="/monitors/$id"
                    params={{ id: incident.monitorId }}
                    className="flex items-center gap-2 font-medium hover:underline"
                  >
                    <span
                      className={
                        incident.resolvedAt === null
                          ? "size-2 shrink-0 rounded-full bg-destructive"
                          : "size-2 shrink-0 rounded-full bg-success"
                      }
                    />
                    {incident.monitorName}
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
                {incident.cause}
              </TableCell>
              <TableCell className="font-mono tabular-nums">
                {formatDateTime(incident.startedAt)}
              </TableCell>
              <TableCell className="pr-4 text-right font-mono tabular-nums">
                {incident.resolvedAt === null ? (
                  <span className="text-destructive">{m.incident_ongoing()}</span>
                ) : (
                  formatDuration(incident.resolvedAt - incident.startedAt)
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

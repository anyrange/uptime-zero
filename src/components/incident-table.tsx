// Incidents, newest first. Open ones show how long they have lasted so far.
import { Link } from "@tanstack/react-router";

import { Badge } from "#/components/ui/badge.tsx";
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
    <Table>
      <TableHeader>
        <TableRow>
          {props.showMonitor && <TableHead>{m.incident_monitor()}</TableHead>}
          <TableHead>{m.incident_cause()}</TableHead>
          <TableHead>{m.incident_started()}</TableHead>
          <TableHead className="text-right">{m.incident_duration()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {props.incidents.map((incident) => (
          <TableRow key={incident.id}>
            {props.showMonitor && (
              <TableCell>
                <Link
                  to="/monitors/$id"
                  params={{ id: incident.monitorId }}
                  className="font-medium hover:underline"
                >
                  {incident.monitorName}
                </Link>
              </TableCell>
            )}
            <TableCell className="max-w-80 truncate">{incident.cause}</TableCell>
            <TableCell className="tabular-nums">{formatDateTime(incident.startedAt)}</TableCell>
            <TableCell className="text-right tabular-nums">
              {incident.resolvedAt === null ? (
                <Badge variant="destructive">{m.incident_ongoing()}</Badge>
              ) : (
                formatDuration(incident.resolvedAt - incident.startedAt)
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

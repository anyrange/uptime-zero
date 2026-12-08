// Incidents as compact rows in one bordered panel: monitor, cause, when and for how long. The
// overview's open and resolved sections use it; the full history is IncidentTable.
import { Link } from "@tanstack/react-router";

import type { Incident } from "#/contracts/monitors.ts";
import { formatDuration, formatRelative } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

export function IncidentList(props: {
  readonly incidents: ReadonlyArray<Incident>;
  readonly now: number;
}) {
  return (
    <ul className="divide-y overflow-hidden rounded-lg border">
      {props.incidents.map((incident) => (
        <li key={incident.id}>
          <Link
            to="/monitors/$id"
            params={{ id: incident.monitorId }}
            className="flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-muted/50"
          >
            <span
              className={
                incident.resolvedAt === null
                  ? "size-2 shrink-0 rounded-full bg-destructive"
                  : "size-2 shrink-0 rounded-full bg-success"
              }
            />
            <span className="shrink-0 font-medium">{incident.monitorName}</span>
            <span className="min-w-0 truncate text-muted-foreground">{incident.cause}</span>
            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
              {incident.resolvedAt === null
                ? m.incident_ongoing_since({ time: formatRelative(incident.startedAt, props.now) })
                : m.incident_lasted({
                    duration: formatDuration(incident.resolvedAt - incident.startedAt),
                  })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

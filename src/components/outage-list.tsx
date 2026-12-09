// Outages as compact rows in one bordered panel: monitor, cause, when and for how long. The
// overview's open and resolved sections use it; the full history is OutageTable.
import { Link } from "@tanstack/react-router";

import type { Outage } from "#/contracts/monitors.ts";
import { formatDuration, formatRelative } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

export function OutageList(props: {
  readonly outages: ReadonlyArray<Outage>;
  readonly now: number;
}) {
  return (
    <ul className="divide-y overflow-hidden rounded-lg border">
      {props.outages.map((outage) => (
        <li key={outage.id}>
          <Link
            to="/monitors/$id"
            params={{ id: outage.monitorId }}
            className="flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-muted/50"
          >
            <span
              className={
                outage.resolvedAt === null
                  ? "size-2 shrink-0 rounded-full bg-destructive"
                  : "size-2 shrink-0 rounded-full bg-success"
              }
            />
            <span className="shrink-0 font-medium">{outage.monitorName}</span>
            <span className="min-w-0 truncate text-muted-foreground">{outage.cause}</span>
            <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
              {outage.resolvedAt === null
                ? m.outage_ongoing_since({ time: formatRelative(outage.startedAt, props.now) })
                : m.outage_lasted({
                    duration: formatDuration(outage.resolvedAt - outage.startedAt),
                  })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

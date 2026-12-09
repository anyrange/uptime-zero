// An incident's updates, newest first: each one's state, when it was posted, and its message.
import { incidentStateLabel } from "#/components/incident-status.tsx";
import type { IncidentState } from "#/contracts/incidents.ts";
import { formatDateTime } from "#/lib/format.ts";

export function IncidentTimeline(props: {
  readonly updates: ReadonlyArray<{
    readonly state: IncidentState;
    readonly message: string;
    readonly createdAt: number;
  }>;
}) {
  return (
    <ol className="flex flex-col gap-4">
      {props.updates.map((update) => (
        <li key={update.createdAt} className="flex flex-col gap-1 border-l-2 pl-3">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-medium">{incidentStateLabel(update.state)}</span>
            <time
              dateTime={new Date(update.createdAt).toISOString()}
              className="font-mono text-xs text-muted-foreground tabular-nums"
            >
              {formatDateTime(update.createdAt)}
            </time>
          </div>
          <p className="text-sm whitespace-pre-line text-muted-foreground">{update.message}</p>
        </li>
      ))}
    </ol>
  );
}

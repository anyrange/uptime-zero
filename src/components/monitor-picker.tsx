// Choosing monitors from a checklist, for the forms that attach monitors to something: a
// notification channel, a status page.
import { StatusDot } from "#/components/monitor-status.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import type { Monitor } from "#/contracts/monitors.ts";
import { monitorTarget } from "#/lib/monitor-target.ts";
import { displayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export function MonitorPicker(props: {
  readonly monitors: ReadonlyArray<Monitor>;
  readonly value: ReadonlyArray<string>;
  readonly onChange: (ids: ReadonlyArray<string>) => void;
}) {
  if (props.monitors.length === 0) {
    return <p className="text-sm text-muted-foreground">{m.monitor_picker_empty()}</p>;
  }
  return (
    <div className="flex max-h-64 flex-col overflow-y-auto rounded-lg border">
      {props.monitors.map((monitor) => (
        <label
          key={monitor.id}
          className="flex min-w-0 cursor-pointer items-center gap-3 border-b px-3 py-2 text-sm last:border-b-0 hover:bg-muted/50"
        >
          <Checkbox
            checked={props.value.includes(monitor.id)}
            onCheckedChange={(next) =>
              props.onChange(
                next ? [...props.value, monitor.id] : props.value.filter((id) => id !== monitor.id),
              )
            }
          />
          <StatusDot status={displayStatus(monitor)} />
          <span className="max-w-[60%] truncate">{monitor.name}</span>
          <span className="min-w-0 flex-1 truncate text-right font-mono text-xs text-muted-foreground">
            {monitorTarget(monitor)}
          </span>
        </label>
      ))}
    </div>
  );
}

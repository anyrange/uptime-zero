// Response time per check as thin bars, oldest on the left. A failed check is a faint red bar
// at full height, so outages read as gaps in colour rather than as zero latency. `slots` keeps
// the bar width steady: a new monitor's few checks sit on the right instead of filling the width.
import { cn } from "cn";

import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import type { Check } from "#/contracts/monitors.ts";
import { formatDateTime, formatLatency } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

export function LatencyChart(props: {
  readonly checks: ReadonlyArray<Check>;
  readonly slots: number;
}) {
  const empty = Math.max(0, props.slots - props.checks.length);
  const max = Math.max(1, ...props.checks.map((check) => check.latencyMs ?? 0));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between font-mono text-xs text-muted-foreground tabular-nums">
        <span>{formatLatency(max)}</span>
      </div>
      <div
        role="img"
        aria-label={m.latency_chart_label({ count: props.checks.length })}
        className="flex h-32 items-end gap-px border-b"
      >
        {Array.from({ length: empty }, (_, index) => (
          <span key={index} className="min-w-0.5 flex-1" />
        ))}
        {props.checks.map((check) => (
          <Tooltip key={check.checkedAt}>
            <TooltipTrigger
              render={
                <span
                  className={cn(
                    "min-w-0.5 flex-1 rounded-t-[1px] transition-colors",
                    check.ok
                      ? "bg-foreground/25 hover:bg-foreground/60"
                      : "bg-destructive/30 hover:bg-destructive/60",
                  )}
                  style={{
                    height: check.ok ? `${((check.latencyMs ?? 0) / max) * 100}%` : "100%",
                  }}
                />
              }
            />
            <TooltipContent className="font-mono">
              {formatDateTime(check.checkedAt)} ·{" "}
              {check.latencyMs === null ? check.error : formatLatency(check.latencyMs)}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}

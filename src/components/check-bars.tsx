// A row of bars, one per check or per day, coloured by how it went. Hover shows the details.
import { cn } from "cn";

import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import type { Check } from "#/contracts/monitors.ts";
import type { StatusDay } from "#/contracts/status.ts";
import { formatDate, formatDateTime, formatLatency, formatPercent } from "#/lib/format.ts";
import { m } from "#/paraglide/messages.js";

function Bars(props: { readonly children: React.ReactNode; readonly label: string }) {
  return (
    <div role="img" aria-label={props.label} className="flex h-8 items-stretch gap-0.5">
      {props.children}
    </div>
  );
}

function Bar(props: {
  readonly tone: "up" | "down" | "partial" | "empty";
  readonly title: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "min-w-1 flex-1 rounded-sm",
              props.tone === "up" && "bg-success",
              props.tone === "down" && "bg-destructive",
              props.tone === "partial" && "bg-warning",
              props.tone === "empty" && "bg-muted",
            )}
          />
        }
      />
      <TooltipContent>{props.title}</TooltipContent>
    </Tooltip>
  );
}

/** Checks, oldest first. */
export function CheckBars(props: { readonly checks: ReadonlyArray<Check> }) {
  return (
    <Bars label={m.checks_recent_label({ count: props.checks.length })}>
      {props.checks.map((check) => (
        <Bar
          key={check.checkedAt}
          tone={check.ok ? "up" : "down"}
          title={[
            formatDateTime(check.checkedAt),
            check.latencyMs === null ? check.error : formatLatency(check.latencyMs),
          ]
            .filter((part) => part !== null)
            .join(" · ")}
        />
      ))}
    </Bars>
  );
}

const DAY = 86_400_000;

/** The last `count` days ending today (UTC), empty where nothing was checked. */
export function DayBars(props: {
  readonly days: ReadonlyArray<StatusDay>;
  readonly count: number;
  readonly now: number;
}) {
  const today = Math.floor(props.now / DAY) * DAY;
  const byDay = new Map(props.days.map((day) => [day.day, day]));
  const slots = Array.from(
    { length: props.count },
    (_, index) => today - (props.count - 1 - index) * DAY,
  );
  return (
    <Bars label={m.status_days_label({ count: props.count })}>
      {slots.map((slot) => {
        const day = byDay.get(slot);
        if (day === undefined)
          return (
            <Bar key={slot} tone="empty" title={`${formatDate(slot)} · ${m.status_no_data()}`} />
          );
        const ratio = day.up / day.total;
        return (
          <Bar
            key={slot}
            tone={ratio === 1 ? "up" : ratio === 0 ? "down" : "partial"}
            title={`${formatDate(slot)} · ${formatPercent(ratio)}`}
          />
        );
      })}
    </Bars>
  );
}

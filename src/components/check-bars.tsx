// A row of bars, one per check or per day, coloured by how it went. Hover shows the details.
// A day with some failures or slow checks stays green with a red band at the bottom, as tall as
// its share of failures, an amber band above it for its share of degraded checks, and a blue one
// for checks made during maintenance (DESIGN.md, "Uptime bars").
import { cn } from "cn";

import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";
import type { Check } from "#/contracts/monitors.ts";
import type { StatusDay } from "#/contracts/status.ts";
import { formatDate, formatDateTime, formatLatency, formatPercent } from "#/lib/format.ts";
import { checkStatus, dayBar } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

function Bars(props: {
  readonly children: React.ReactNode;
  readonly label: string;
  readonly className?: string | undefined;
}) {
  return (
    <div
      role="img"
      aria-label={props.label}
      className={cn("flex h-6 items-stretch gap-0.5", props.className)}
    >
      {props.children}
    </div>
  );
}

function Bar(props: {
  readonly tone: "up" | "degraded" | "down" | "maintenance" | "empty";
  /** Shares (0–1) shown as bands at the bottom of the bar, stacked in this order. */
  readonly bands?: {
    readonly failures: number;
    readonly degraded: number;
    readonly maintenance: number;
  };
  readonly title: string;
}) {
  const failures = bandHeight(props.bands?.failures);
  const degraded = bandHeight(props.bands?.degraded);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "relative min-w-0.5 flex-1 overflow-hidden rounded-[2px] transition-opacity hover:opacity-80",
              props.tone === "up" && "bg-success",
              props.tone === "degraded" && "bg-warning",
              props.tone === "down" && "bg-destructive",
              props.tone === "maintenance" && "bg-maintenance",
              props.tone === "empty" && "bg-muted",
            )}
          >
            <Band className="bg-destructive" bottom={0} height={failures} />
            <Band className="bg-warning" bottom={failures} height={degraded} />
            <Band
              className="bg-maintenance"
              bottom={failures + degraded}
              height={bandHeight(props.bands?.maintenance)}
            />
          </span>
        }
      />
      <TooltipContent className="font-mono">{props.title}</TooltipContent>
    </Tooltip>
  );
}

/** A band's height in percent: at least a sliver, so one check in a day still shows. */
const bandHeight = (share: number | undefined) =>
  share === undefined || share <= 0 ? 0 : Math.max(share * 100, 8);

/** A band at the bottom of a bar, `bottom` percent up from its foot. */
function Band(props: {
  readonly className: string;
  readonly bottom: number;
  readonly height: number;
}) {
  if (props.height <= 0) {
    return null;
  }
  return (
    <span
      className={cn("absolute inset-x-0", props.className)}
      style={{ bottom: `${props.bottom}%`, height: `${props.height}%` }}
    />
  );
}

/**
 * Checks, oldest first. With `slots`, the row always has that many bars: empty ones on the left
 * until there are enough checks, so a new monitor's first check is one thin bar, not a wide one.
 */
export function CheckBars(props: {
  readonly checks: ReadonlyArray<Check>;
  readonly slots?: number;
  readonly className?: string;
}) {
  const empty = Math.max(0, (props.slots ?? 0) - props.checks.length);
  return (
    <Bars label={m.checks_recent_label({ count: props.checks.length })} className={props.className}>
      {Array.from({ length: empty }, (_, index) => (
        <span key={`empty-${index}`} className="min-w-0.5 flex-1 rounded-[2px] bg-muted" />
      ))}
      {props.checks.map((check) => (
        <Bar
          key={check.checkedAt}
          tone={checkStatus(check)}
          title={[
            formatDateTime(check.checkedAt),
            check.maintenance ? m.status_maintenance() : null,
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
  readonly className?: string;
}) {
  const today = Math.floor(props.now / DAY) * DAY;
  const byDay = new Map(props.days.map((day) => [day.day, day]));
  const slots = Array.from(
    { length: props.count },
    (_, index) => today - (props.count - 1 - index) * DAY,
  );
  return (
    <Bars label={m.status_days_label({ count: props.count })} className={props.className}>
      {slots.map((slot) => {
        const day = byDay.get(slot);
        if (day === undefined) {
          return (
            <Bar key={slot} tone="empty" title={`${formatDate(slot)} · ${m.status_no_data()}`} />
          );
        }
        const bar = dayBar(day);
        return (
          <Bar
            key={slot}
            tone={bar.tone}
            bands={bar}
            title={`${formatDate(slot)} · ${bar.uptime === null ? m.status_maintenance() : formatPercent(bar.uptime)}`}
          />
        );
      })}
    </Bars>
  );
}

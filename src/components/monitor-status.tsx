import { cn } from "cn";

import { Badge } from "#/components/ui/badge.tsx";
import type { MonitorStatus as Status } from "#/contracts/monitors.ts";
import { m } from "#/paraglide/messages.js";

/** A paused monitor shows as paused whatever its last status was. */
export type DisplayStatus = Status | "paused";

export const displayStatus = (monitor: { readonly status: Status; readonly paused: boolean }) =>
  monitor.paused ? "paused" : monitor.status;

const dotClass: Record<DisplayStatus, string> = {
  up: "bg-success",
  down: "bg-destructive",
  pending: "bg-muted-foreground/50",
  paused: "bg-warning",
};

export const statusLabel = (status: DisplayStatus) =>
  ({
    up: m.status_up(),
    down: m.status_down(),
    pending: m.status_pending(),
    paused: m.status_paused(),
  })[status];

export function StatusDot(props: { readonly status: DisplayStatus; readonly className?: string }) {
  return (
    <span
      role="img"
      aria-label={statusLabel(props.status)}
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full",
        dotClass[props.status],
        props.className,
      )}
    />
  );
}

export function StatusBadge(props: { readonly status: DisplayStatus }) {
  return (
    <Badge variant={props.status === "down" ? "destructive" : "outline"}>
      <StatusDot status={props.status} />
      {statusLabel(props.status)}
    </Badge>
  );
}

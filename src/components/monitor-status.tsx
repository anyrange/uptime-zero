import { cn } from "cn";

import { Badge } from "#/components/ui/badge.tsx";
import type { DisplayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

const dotClass: Record<DisplayStatus, string> = {
  up: "bg-success",
  degraded: "bg-warning",
  down: "bg-destructive",
  pending: "bg-muted-foreground/50",
  maintenance: "bg-maintenance",
  paused: "bg-warning",
};

export const statusLabel = (status: DisplayStatus) =>
  ({
    up: m.status_up(),
    degraded: m.status_degraded(),
    down: m.status_down(),
    pending: m.status_pending(),
    maintenance: m.status_maintenance(),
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

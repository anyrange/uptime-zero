// How an incident's impact and state read and look: a minor one is amber, a major or critical one
// red, and a resolved one green whatever its impact.
import { cn } from "cn";

import { Badge } from "#/components/ui/badge.tsx";
import type { IncidentImpact, IncidentState } from "#/contracts/incidents.ts";
import { m } from "#/paraglide/messages.js";

export const impactLabel = (impact: IncidentImpact) =>
  ({
    minor: m.incident_impact_minor(),
    major: m.incident_impact_major(),
    critical: m.incident_impact_critical(),
  })[impact];

export const incidentStateLabel = (state: IncidentState) =>
  ({
    investigating: m.incident_state_investigating(),
    identified: m.incident_state_identified(),
    monitoring: m.incident_state_monitoring(),
    resolved: m.incident_state_resolved(),
  })[state];

/** The status colour of an incident: its impact while open, up once resolved. */
export const incidentTone = (incident: {
  readonly impact: IncidentImpact;
  readonly state: IncidentState;
}) => (incident.state === "resolved" ? "up" : incident.impact === "minor" ? "degraded" : "down");

const dotClass = { up: "bg-success", degraded: "bg-warning", down: "bg-destructive" } as const;

export function IncidentDot(props: {
  readonly incident: { readonly impact: IncidentImpact; readonly state: IncidentState };
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        dotClass[incidentTone(props.incident)],
        props.className,
      )}
    />
  );
}

export function IncidentStateBadge(props: {
  readonly incident: { readonly impact: IncidentImpact; readonly state: IncidentState };
}) {
  return (
    <Badge variant="outline">
      <IncidentDot incident={props.incident} />
      {incidentStateLabel(props.incident.state)}
    </Badge>
  );
}

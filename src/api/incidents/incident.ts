import type { IncidentState } from "#/contracts/incidents.ts";

/**
 * An incident after an update posted at `at`: it takes the update's state. A `resolved` update
 * resolves it, keeping the first resolution if it already was; any other state reopens it.
 */
export const afterUpdate = (
  incident: { readonly resolvedAt: number | null },
  update: { readonly state: IncidentState },
  at: number,
) => ({
  state: update.state,
  resolvedAt: update.state === "resolved" ? (incident.resolvedAt ?? at) : null,
});

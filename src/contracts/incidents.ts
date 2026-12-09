// Incidents: what the admin tells status page visitors about a problem, as a timeline of updates.
// Not to be confused with outages, which checks open and resolve on their own (`monitors.ts`).
import * as Schema from "effect/Schema";

import { isHttpUrl } from "./monitors.ts";

/** How bad it is for visitors: it colours the incident on the status page. */
export const IncidentImpact = Schema.Literals(["minor", "major", "critical"]);
export type IncidentImpact = typeof IncidentImpact.Type;

/** Where the work stands, in the order it usually goes. The latest update sets it. */
export const IncidentState = Schema.Literals([
  "investigating",
  "identified",
  "monitoring",
  "resolved",
]);
export type IncidentState = typeof IncidentState.Type;

/**
 * The state a new update most likely moves to: the next one in order. A resolved incident stays
 * resolved; posting another state reopens it.
 */
export const suggestedState = (current: IncidentState): IncidentState => {
  const states = IncidentState.literals;
  return states[Math.min(states.indexOf(current) + 1, states.length - 1)] ?? "resolved";
};

export const MAX_INCIDENT_MESSAGE_LENGTH = 5000;

/** One entry on the timeline. */
export const IncidentUpdateInput = Schema.Struct({
  state: IncidentState,
  message: Schema.Trimmed.check(
    Schema.isNonEmpty(),
    Schema.isMaxLength(MAX_INCIDENT_MESSAGE_LENGTH),
  ),
});
export type IncidentUpdateInput = typeof IncidentUpdateInput.Type;

/** A write-up of what happened, linked from the status page. */
export const PostmortemUrl = Schema.Trimmed.check(isHttpUrl, Schema.isMaxLength(2048));

/** What the admin sets on an incident besides its updates. */
export const IncidentInput = Schema.Struct({
  title: Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(200)),
  impact: IncidentImpact,
  /** The affected monitors; the incident shows on every enabled status page listing one. */
  monitorIds: Schema.Array(Schema.String),
  postmortemUrl: Schema.NullOr(PostmortemUrl),
});
export type IncidentInput = typeof IncidentInput.Type;

/** A new incident starts with its first update. */
export const NewIncident = Schema.Struct({ ...IncidentInput.fields, update: IncidentUpdateInput });
export type NewIncident = typeof NewIncident.Type;

export const IncidentUpdate = Schema.Struct({
  ...IncidentUpdateInput.fields,
  id: Schema.String,
  createdAt: Schema.Number,
});
export type IncidentUpdate = typeof IncidentUpdate.Type;

/** An incident in a list: everything but its updates. */
export const IncidentSummary = Schema.Struct({
  ...IncidentInput.fields,
  id: Schema.String,
  state: IncidentState,
  startedAt: Schema.Number,
  /** When the latest update resolved it; `null` while it is open. */
  resolvedAt: Schema.NullOr(Schema.Number),
});
export type IncidentSummary = typeof IncidentSummary.Type;

export const Incident = Schema.Struct({
  ...IncidentSummary.fields,
  /** Newest first. */
  updates: Schema.Array(IncidentUpdate),
});
export type Incident = typeof Incident.Type;

export class IncidentNotFound extends Schema.TaggedError<IncidentNotFound>()(
  "IncidentNotFound",
  {},
) {}

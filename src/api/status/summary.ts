// A status page's public JSON summary, for scripts and other sites. Its shape is a public contract,
// documented in docs/architecture.md: add fields, never rename or remove one. Times are ISO 8601.
import { pageStatus, statusPagePath } from "#/contracts/status.ts";
import type { IncidentImpact, IncidentState } from "#/contracts/incidents.ts";
import type { MonitorStatus } from "#/contracts/monitors.ts";
import type { PageStatus } from "#/contracts/status.ts";

import type { StatusSnapshot } from "./StatusPages.ts";

export interface StatusSummary {
  readonly page: { readonly name: string; readonly url: string };
  readonly status: PageStatus;
  readonly monitors: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly status: MonitorStatus | "paused";
  }>;
  readonly activeIncidents: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly impact: IncidentImpact;
    readonly state: IncidentState;
    readonly startedAt: string;
    readonly monitors: ReadonlyArray<string>;
    readonly latestUpdate: {
      readonly state: IncidentState;
      readonly message: string;
      readonly createdAt: string;
    } | null;
  }>;
  readonly maintenance: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly description: string;
    /** Going on now, rather than coming up. */
    readonly active: boolean;
    readonly startsAt: string;
    readonly endsAt: string;
    readonly monitors: ReadonlyArray<string>;
  }>;
  readonly generatedAt: string;
}

const iso = (time: number) => new Date(time).toISOString();

export function toSummary(snapshot: StatusSnapshot, origin: string): StatusSummary {
  return {
    page: { name: snapshot.name, url: `${origin}${statusPagePath(snapshot.slug)}` },
    status: pageStatus(snapshot.monitors).status,
    monitors: snapshot.monitors.map((monitor) => ({
      id: monitor.id,
      name: monitor.name,
      status: monitor.paused ? "paused" : monitor.status,
    })),
    activeIncidents: snapshot.incidents
      .filter((incident) => incident.resolvedAt === null)
      .map((incident) => {
        const [latest] = incident.updates;
        return {
          id: incident.id,
          title: incident.title,
          impact: incident.impact,
          state: incident.state,
          startedAt: iso(incident.startedAt),
          monitors: incident.monitors,
          latestUpdate:
            latest === undefined
              ? null
              : { state: latest.state, message: latest.message, createdAt: iso(latest.createdAt) },
        };
      }),
    maintenance: snapshot.maintenance.map((window) => ({
      id: window.id,
      title: window.title,
      description: window.description,
      active: window.startsAt <= snapshot.generatedAt,
      startsAt: iso(window.startsAt),
      endsAt: iso(window.endsAt),
      monitors: window.monitors,
    })),
    generatedAt: iso(snapshot.generatedAt),
  };
}

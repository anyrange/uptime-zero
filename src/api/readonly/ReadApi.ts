// What an API token may read, shared by the JSON API (`http.ts`) and the MCP tools (`tools.ts`).
// Each read reuses the admin's service and answers its public view (`views.ts`).
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import type { MonitorNotFound } from "#/contracts/monitors.ts";

import { Incidents } from "../incidents/Incidents.ts";
import { Monitors } from "../monitors/Monitors.ts";
import {
  incidentView,
  monitorDetailView,
  monitorListView,
  outageView,
  statusView,
} from "./views.ts";
import type {
  IncidentView,
  MonitorDetailView,
  MonitorListView,
  OutageView,
  StatusView,
} from "./views.ts";

export class ReadApi extends Context.Service<
  ReadApi,
  {
    readonly status: Effect.Effect<StatusView>;
    readonly monitors: Effect.Effect<MonitorListView>;
    readonly monitor: (id: string) => Effect.Effect<MonitorDetailView, MonitorNotFound>;
    readonly outages: Effect.Effect<{ readonly outages: ReadonlyArray<OutageView> }>;
    readonly incidents: Effect.Effect<{ readonly incidents: ReadonlyArray<IncidentView> }>;
  }
>()("uptime-zero/readonly/ReadApi") {}

const make = Effect.gen(function* () {
  const monitors = yield* Monitors;
  const incidents = yield* Incidents;

  const status = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const [summaries, open] = yield* Effect.all([monitors.list, incidents.shown(now)], {
      concurrency: "unbounded",
    });
    return statusView(
      summaries.map((summary) => summary.monitor),
      open.map((shown) => shown.incident).filter((incident) => incident.resolvedAt === null),
      now,
    );
  }).pipe(Effect.withSpan("ReadApi.status"));

  return ReadApi.of({
    status,
    monitors: monitors.list.pipe(Effect.map(monitorListView)),
    monitor: (id) => monitors.get(id).pipe(Effect.map(monitorDetailView)),
    outages: monitors.listOutages.pipe(
      Effect.map((outages) => ({ outages: outages.map(outageView) })),
    ),
    incidents: incidents.list.pipe(Effect.map((list) => ({ incidents: list.map(incidentView) }))),
  });
});

export const layer = Layer.effect(ReadApi, make);

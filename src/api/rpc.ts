// Each procedure calls one service method; the rules live in the services.
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FetchHttpClient from "effect/http/FetchHttpClient";

import { Rpcs } from "#/contracts/rpc.ts";

import * as Rollups from "./checks/Rollups.ts";
import * as Incidents from "./incidents/Incidents.ts";
import * as Maintenance from "./maintenance/Maintenance.ts";
import * as Monitors from "./monitors/Monitors.ts";
import * as Notifications from "./notifications/Notifications.ts";
import * as Settings from "./settings/Settings.ts";
import * as StatusPages from "./status/StatusPages.ts";

export const layerHandlers = Rpcs.toLayer(
  Effect.gen(function* () {
    const monitors = yield* Monitors.Monitors;
    const statusPages = yield* StatusPages.StatusPages;
    const notifications = yield* Notifications.Notifications;
    const settings = yield* Settings.Settings;
    const incidents = yield* Incidents.Incidents;
    const maintenance = yield* Maintenance.Maintenance;
    return Rpcs.of({
      getStatusPage: ({ slug }) => statusPages.view(slug),
      session: () => Effect.void,
      listMonitors: () => monitors.list,
      getMonitor: ({ id }) => monitors.get(id),
      createMonitor: (input) => monitors.create(input),
      updateMonitor: ({ id, ...input }) => monitors.update(id, input),
      setMonitorPaused: ({ id, paused }) => monitors.setPaused(id, paused),
      deleteMonitor: ({ id }) => monitors.remove(id),
      rotatePingToken: ({ id }) => monitors.rotatePingToken(id),
      listOutages: () => monitors.listOutages,
      importMonitors: (file) => monitors.importAll(file),
      listChannels: () => notifications.list,
      createChannel: (input) => notifications.create(input),
      updateChannel: ({ id, ...input }) => notifications.update(id, input),
      deleteChannel: ({ id }) => notifications.remove(id),
      testChannel: ({ id }) => notifications.test(id),
      listStatusPages: () => statusPages.list,
      createStatusPage: (input) => statusPages.create(input),
      updateStatusPage: ({ id, ...input }) => statusPages.update(id, input),
      deleteStatusPage: ({ id }) => statusPages.remove(id),
      listIncidents: () => incidents.list,
      getIncident: ({ id }) => incidents.get(id),
      createIncident: (input) => incidents.create(input),
      updateIncident: ({ id, ...input }) => incidents.update(id, input),
      postIncidentUpdate: ({ id, ...update }) => incidents.postUpdate(id, update),
      deleteIncident: ({ id }) => incidents.remove(id),
      listMaintenance: () => maintenance.list,
      createMaintenance: (input) => maintenance.create(input),
      updateMaintenance: ({ id, ...input }) => maintenance.update(id, input),
      deleteMaintenance: ({ id }) => maintenance.remove(id),
      getSettings: () => settings.get,
      updateSettings: (value) => settings.update(value),
    });
  }),
).pipe(
  Layer.provide(
    Layer.mergeAll(
      Monitors.layer.pipe(Layer.provide(Rollups.layer)),
      StatusPages.layer.pipe(
        Layer.provide(Layer.mergeAll(Rollups.layer, Incidents.layer, Maintenance.layer)),
      ),
      Incidents.layer,
      Maintenance.layer,
      Settings.layer,
      // Test sends go out from the request that asks for them.
      Notifications.layer.pipe(Layer.provide(FetchHttpClient.layer)),
    ),
  ),
);

// Each procedure calls one service method; the rules live in the services.
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FetchHttpClient from "effect/http/FetchHttpClient";

import { Rpcs } from "#/contracts/rpc.ts";

import * as Rollups from "./checks/Rollups.ts";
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
      listIncidents: () => monitors.listIncidents,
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
      getSettings: () => settings.get,
      updateSettings: (value) => settings.update(value),
    });
  }),
).pipe(
  Layer.provide(
    Layer.mergeAll(
      Layer.mergeAll(Monitors.layer, StatusPages.layer).pipe(Layer.provide(Rollups.layer)),
      Settings.layer,
      // Test sends go out from the request that asks for them.
      Notifications.layer.pipe(Layer.provide(FetchHttpClient.layer)),
    ),
  ),
);

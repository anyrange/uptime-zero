// Each procedure calls one service method; the rules live in the services.
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { Rpcs } from "#/contracts/rpc.ts";

import * as Monitors from "./monitors/Monitors.ts";
import * as StatusPages from "./status/StatusPages.ts";

export const layerHandlers = Rpcs.toLayer(
  Effect.gen(function* () {
    const monitors = yield* Monitors.Monitors;
    const statusPages = yield* StatusPages.StatusPages;
    return Rpcs.of({
      getStatusPage: () => statusPages.get,
      session: () => Effect.void,
      listMonitors: () => monitors.list,
      getMonitor: ({ id }) => monitors.get(id),
      createMonitor: (input) => monitors.create(input),
      updateMonitor: ({ id, ...input }) => monitors.update(id, input),
      setMonitorPaused: ({ id, paused }) => monitors.setPaused(id, paused),
      deleteMonitor: ({ id }) => monitors.remove(id),
      listIncidents: () => monitors.listIncidents,
    });
  }),
).pipe(Layer.provide(Layer.mergeAll(Monitors.layer, StatusPages.layer)));

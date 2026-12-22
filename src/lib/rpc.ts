// The browser's side of the API: `AtomRpc` turns the shared `Rpcs` group into atoms. Queries
// re-run when a mutation passes the same reactivity key, so writes refresh what they changed.
// Route loaders `preload` the atoms a screen reads, so it renders with its data already there.
import { scheduleTask } from "@effect/atom-react";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import type * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import * as AtomRpc from "effect/reactivity/AtomRpc";
import * as RpcClient from "effect/rpc/RpcClient";
import * as RpcSerialization from "effect/rpc/RpcSerialization";

import { Rpcs } from "#/contracts/rpc.ts";

export class Api extends AtomRpc.Service<Api>()("Api", {
  group: Rpcs,
  // Same origin: the Worker that serves the app answers /rpc/, and the session cookie rides
  // along. The serialization must match the server's (src/api/App.ts).
  // The client posts to `${url}/`, so requests go to /rpc/, where the server listens.
  protocol: RpcClient.layerProtocolHttp({ url: "/rpc" }).pipe(
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(RpcSerialization.layerJson),
  ),
}) {}

/** Everything that reads monitors, checks or outages; every monitor mutation passes it. */
export const monitorKeys = ["monitors"];

export const sessionAtom = Api.query("session", undefined);
export const monitorsAtom = Api.query("listMonitors", undefined, { reactivityKeys: monitorKeys });
export const outagesAtom = Api.query("listOutages", undefined, { reactivityKeys: monitorKeys });
/** Incidents; they list their monitors, so monitor mutations refresh them too. */
export const incidentKeys = ["incidents"];
export const incidentsAtom = Api.query("listIncidents", undefined, {
  reactivityKeys: [...incidentKeys, ...monitorKeys],
});
export const incidentAtom = (id: string) =>
  Api.query("getIncident", { id }, { reactivityKeys: [...incidentKeys, ...monitorKeys] });
/** Maintenance windows; they list their monitors, so monitor mutations refresh them too. */
export const maintenanceKeys = ["maintenance"];
export const maintenanceAtom = Api.query("listMaintenance", undefined, {
  reactivityKeys: [...maintenanceKeys, ...monitorKeys],
});
/** The admin's status pages; they list monitors, so monitor mutations refresh them too. */
export const statusPageKeys = ["statusPages"];
export const statusPagesAtom = Api.query("listStatusPages", undefined, {
  reactivityKeys: [...statusPageKeys, ...monitorKeys],
});
export const publicStatusPageAtom = (slug: string) => Api.query("getStatusPage", { slug });
/** Notification channels; they list their monitors, so monitor mutations refresh them too. */
export const channelKeys = ["channels"];
export const channelsAtom = Api.query("listChannels", undefined, {
  reactivityKeys: [...channelKeys, ...monitorKeys],
});
export const settingsKeys = ["settings"];
export const settingsAtom = Api.query("getSettings", undefined, { reactivityKeys: settingsKeys });
/** Sign-in and API access: the Access application and the API tokens. */
export const accessKeys = ["access"];
export const signInOptionsAtom = Api.query("signInOptions", undefined, {
  reactivityKeys: accessKeys,
});
export const cloudflareAccessAtom = Api.query("getCloudflareAccess", undefined, {
  reactivityKeys: accessKeys,
});
export const apiTokensAtom = Api.query("listApiTokens", undefined, { reactivityKeys: accessKeys });
export const monitorAtom = (id: string) =>
  Api.query("getMonitor", { id }, { reactivityKeys: monitorKeys });

/** The tag of the typed failure in `result`, such as `Unauthorized` or `MonitorNotFound`. */
export function failureTag(result: AsyncResult.AsyncResult<unknown, unknown>): string | undefined {
  const error = AsyncResult.error(result);
  if (error._tag === "None") {
    return undefined;
  }
  const value = error.value;
  return typeof value === "object" &&
    value !== null &&
    "_tag" in value &&
    typeof value._tag === "string"
    ? value._tag
    : undefined;
}

/**
 * What a screen shows of `result`: its value, or, when a refetch could not reach the server or the
 * server broke, the last one, so a dropped request does not take the screen, and a form being
 * filled in, with it. The API's own answers (`Unauthorized`, `MonitorNotFound`) replace the value.
 */
export function shownValue<A, E>(result: AsyncResult.AsyncResult<A, E>): Option.Option<A> {
  const tag = failureTag(result);
  return tag === undefined || tag === "RpcClientError" ? AsyncResult.value(result) : Option.none();
}

/**
 * The app's one atom registry (main.tsx provides it to React). An atom nothing reads stays cached
 * for a minute, so a preloaded screen, or one visited a moment ago, renders at once.
 */
export const registry = AtomRegistry.make({ scheduleTask, defaultIdleTTL: 60_000 });

/**
 * Resolves with `atom`'s result once it has settled, for route loaders. A cached success resolves
 * at once and, unless `revalidate` is false, refetches behind it; the screen shows the cached
 * value until the new one lands.
 */
export function preload<A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  options?: { readonly revalidate?: boolean },
): Promise<AsyncResult.AsyncResult<A, E>> {
  const current = registry.get(atom);
  if (AsyncResult.isSuccess(current) && !current.waiting) {
    if (options?.revalidate !== false) {
      registry.refresh(atom);
    }
    return Promise.resolve(current);
  }
  // A cached failure is asked again rather than shown again.
  if (AsyncResult.isFailure(current) && !current.waiting) {
    registry.refresh(atom);
  }
  return new Promise((resolve) => {
    const cancel = registry.subscribe(
      atom,
      (result) => {
        // A refetch keeps the previous value while `waiting`: wait for the new answer.
        if (!AsyncResult.isInitial(result) && !result.waiting) {
          queueMicrotask(cancel);
          resolve(result);
        }
      },
      { immediate: true },
    );
  });
}

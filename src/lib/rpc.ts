// The browser's side of the API: `AtomRpc` turns the shared `Rpcs` group into atoms. Queries
// re-run when a mutation passes the same reactivity key, so writes refresh what they changed.
import * as Layer from "effect/Layer";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as AtomRpc from "effect/reactivity/AtomRpc";
import * as RpcClient from "effect/rpc/RpcClient";
import * as RpcSerialization from "effect/rpc/RpcSerialization";

import { Rpcs } from "#/contracts/rpc.ts";

export class Api extends AtomRpc.Service<Api>()("Api", {
  group: Rpcs,
  // Same origin: the Web worker forwards /rpc/ to the Api worker, and the session cookie rides
  // along. The serialization must match the server's (src/api/Api.ts).
  // The client posts to `${url}/`, so requests go to /rpc/, where the server listens.
  protocol: RpcClient.layerProtocolHttp({ url: "/rpc" }).pipe(
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(RpcSerialization.layerJson),
  ),
}) {}

/** Everything that reads monitors, checks or incidents; every monitor mutation passes it. */
export const monitorKeys = ["monitors"];

export const sessionAtom = Api.query("session", undefined);
export const monitorsAtom = Api.query("listMonitors", undefined, { reactivityKeys: monitorKeys });
export const incidentsAtom = Api.query("listIncidents", undefined, { reactivityKeys: monitorKeys });
export const statusPageAtom = Api.query("getStatusPage", undefined);
/** Notification channels; they list their monitors, so monitor mutations refresh them too. */
export const channelKeys = ["channels"];
export const channelsAtom = Api.query("listChannels", undefined, {
  reactivityKeys: [...channelKeys, ...monitorKeys],
});
export const settingsKeys = ["settings"];
export const settingsAtom = Api.query("getSettings", undefined, { reactivityKeys: settingsKeys });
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

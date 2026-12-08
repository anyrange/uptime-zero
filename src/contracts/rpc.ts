// The one API between the browser and the server: Effect RPC over `POST /rpc` (JSON).
// The browser calls it same-origin; the Web worker forwards it to the private Api worker.
import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";
import * as RpcGroup from "effect/rpc/RpcGroup";
import * as RpcMiddleware from "effect/rpc/RpcMiddleware";

import {
  Incident,
  Monitor,
  MonitorDetail,
  MonitorInput,
  MonitorNotFound,
  MonitorSummary,
} from "./monitors.ts";
import { StatusPage } from "./status.ts";

export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {}

/**
 * Admits a request that carries a valid session cookie. There is one account, so it provides
 * nothing: being signed in is all a procedure needs to know. The browser sends the cookie on its
 * own (same origin), so the middleware has no client half.
 */
export class Authorization extends RpcMiddleware.Service<Authorization>()("Authorization", {
  error: Unauthorized,
}) {}

const MonitorRef = { id: Schema.String };

export class AdminRpcs extends RpcGroup.make(
  /** Succeeds while signed in; the app's guard calls it. */
  Rpc.make("session"),
  Rpc.make("listMonitors", { success: Schema.Array(MonitorSummary) }),
  Rpc.make("getMonitor", { payload: MonitorRef, success: MonitorDetail, error: MonitorNotFound }),
  Rpc.make("createMonitor", { payload: MonitorInput, success: Monitor }),
  Rpc.make("updateMonitor", {
    payload: { ...MonitorRef, ...MonitorInput.fields },
    success: Monitor,
    error: MonitorNotFound,
  }),
  Rpc.make("setMonitorPaused", {
    payload: { ...MonitorRef, paused: Schema.Boolean },
    success: Monitor,
    error: MonitorNotFound,
  }),
  Rpc.make("deleteMonitor", { payload: MonitorRef, error: MonitorNotFound }),
  Rpc.make("listIncidents", { success: Schema.Array(Incident) }),
).middleware(Authorization) {}

export class PublicRpcs extends RpcGroup.make(Rpc.make("getStatusPage", { success: StatusPage })) {}

export const Rpcs = PublicRpcs.merge(AdminRpcs);

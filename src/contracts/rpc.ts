// The one API between the browser and the server: Effect RPC over `POST /rpc/` (JSON).
// The browser calls it same-origin; the Web worker forwards it to the private Api worker.
import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";
import * as RpcGroup from "effect/rpc/RpcGroup";
import * as RpcMiddleware from "effect/rpc/RpcMiddleware";

import {
  ApiToken,
  ApiTokenName,
  ApiTokenNotFound,
  CloudflareAccess,
  CreatedApiToken,
  SignInOptions,
} from "./access.ts";
import {
  Incident,
  IncidentInput,
  IncidentNotFound,
  IncidentSummary,
  IncidentUpdateInput,
  NewIncident,
} from "./incidents.ts";
import { MaintenanceInput, MaintenanceNotFound, MaintenanceWindow } from "./maintenance.ts";
import {
  Monitor,
  MonitorDetail,
  MonitorExport,
  MonitorInput,
  MonitorNotFound,
  MonitorSummary,
  Outage,
} from "./monitors.ts";
import { Channel, ChannelInput, ChannelNotFound, DeliveryFailed } from "./notifications.ts";
import { Settings } from "./settings.ts";
import {
  PublicStatusPage,
  StatusPage,
  StatusPageInput,
  StatusPageNotFound,
  StatusPageSlugTaken,
} from "./status.ts";

export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", {}) {}

/**
 * Admits a request that carries a valid session cookie, or, when Cloudflare Access sign-in is set
 * up, a valid Access token (src/api/auth/http.ts). There is one account, so it provides nothing:
 * being signed in is all a procedure needs to know. The browser sends the cookie on its own (same
 * origin), so the middleware has no client half.
 */
export class Authorization extends RpcMiddleware.Service<Authorization>()("Authorization", {
  error: Unauthorized,
}) {}

const MonitorRef = { id: Schema.String };
const ChannelRef = { id: Schema.String };
const StatusPageRef = { id: Schema.String };
const IncidentRef = { id: Schema.String };
const MaintenanceRef = { id: Schema.String };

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
  /**
   * Gives a heartbeat a new ping URL; the old one stops working at once. `MonitorNotFound` when
   * no heartbeat has this id.
   */
  Rpc.make("rotatePingToken", { payload: MonitorRef, success: Monitor, error: MonitorNotFound }),
  /** The latest outages of every monitor, newest first. */
  Rpc.make("listOutages", { success: Schema.Array(Outage) }),
  /** Creates every monitor in the file, or none of them. */
  Rpc.make("importMonitors", { payload: MonitorExport, success: Schema.Number }),
  Rpc.make("listChannels", { success: Schema.Array(Channel) }),
  Rpc.make("createChannel", { payload: ChannelInput, success: Channel }),
  Rpc.make("updateChannel", {
    payload: { ...ChannelRef, ...ChannelInput.fields },
    success: Channel,
    error: ChannelNotFound,
  }),
  Rpc.make("deleteChannel", { payload: ChannelRef, error: ChannelNotFound }),
  /** Sends a test message through a saved channel right away. */
  Rpc.make("testChannel", {
    payload: ChannelRef,
    error: Schema.Union([ChannelNotFound, DeliveryFailed]),
  }),
  Rpc.make("listStatusPages", { success: Schema.Array(StatusPage) }),
  Rpc.make("createStatusPage", {
    payload: StatusPageInput,
    success: StatusPage,
    error: StatusPageSlugTaken,
  }),
  Rpc.make("updateStatusPage", {
    payload: { ...StatusPageRef, ...StatusPageInput.fields },
    success: StatusPage,
    error: Schema.Union([StatusPageNotFound, StatusPageSlugTaken]),
  }),
  Rpc.make("deleteStatusPage", { payload: StatusPageRef, error: StatusPageNotFound }),
  /** The latest incidents, newest first. */
  Rpc.make("listIncidents", { success: Schema.Array(IncidentSummary) }),
  Rpc.make("getIncident", { payload: IncidentRef, success: Incident, error: IncidentNotFound }),
  Rpc.make("createIncident", { payload: NewIncident, success: Incident }),
  Rpc.make("updateIncident", {
    payload: { ...IncidentRef, ...IncidentInput.fields },
    success: Incident,
    error: IncidentNotFound,
  }),
  /** Adds an update to the timeline; its state becomes the incident's. */
  Rpc.make("postIncidentUpdate", {
    payload: { ...IncidentRef, ...IncidentUpdateInput.fields },
    success: Incident,
    error: IncidentNotFound,
  }),
  Rpc.make("deleteIncident", { payload: IncidentRef, error: IncidentNotFound }),
  /** Every maintenance window, with its current or next occurrence. */
  Rpc.make("listMaintenance", { success: Schema.Array(MaintenanceWindow) }),
  Rpc.make("createMaintenance", { payload: MaintenanceInput, success: MaintenanceWindow }),
  Rpc.make("updateMaintenance", {
    payload: { ...MaintenanceRef, ...MaintenanceInput.fields },
    success: MaintenanceWindow,
    error: MaintenanceNotFound,
  }),
  Rpc.make("deleteMaintenance", { payload: MaintenanceRef, error: MaintenanceNotFound }),
  Rpc.make("getSettings", { success: Settings }),
  Rpc.make("updateSettings", { payload: Settings, success: Settings }),
  /** The Access application that may sign the admin in; `null` while that is off. */
  Rpc.make("getCloudflareAccess", { success: Schema.NullOr(CloudflareAccess) }),
  Rpc.make("setCloudflareAccess", {
    payload: { access: Schema.NullOr(CloudflareAccess) },
    success: Schema.NullOr(CloudflareAccess),
  }),
  Rpc.make("listApiTokens", { success: Schema.Array(ApiToken) }),
  Rpc.make("createApiToken", { payload: { name: ApiTokenName }, success: CreatedApiToken }),
  /** The token stops working at once. */
  Rpc.make("revokeApiToken", { payload: { id: Schema.String }, error: ApiTokenNotFound }),
).middleware(Authorization) {}

export class PublicRpcs extends RpcGroup.make(
  /** What the sign-in page offers besides the password. */
  Rpc.make("signInOptions", { success: SignInOptions }),
  /** An enabled status page by its address; a disabled one is `StatusPageNotFound` too. */
  Rpc.make("getStatusPage", {
    payload: { slug: Schema.String },
    success: PublicStatusPage,
    error: StatusPageNotFound,
  }),
) {}

export const Rpcs = PublicRpcs.merge(AdminRpcs);

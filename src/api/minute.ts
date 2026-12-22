// What the minute cron does (App.ts): checks and late heartbeats first, then alerts, so a status
// change found this minute is announced this minute. Which monitors are in maintenance is one small
// query for both.
//
// D1's free plan allows 50 queries per invocation, a batch counting as one. The most a run makes is
// 47: 1 for maintenance; 2 to pick and claim monitors and 1 per probe recorded (32); 2 for late
// heartbeats, recorded together; 2 to pick and claim alerts and 1 per alert (8).
import * as Effect from "effect/Effect";

import { Scheduler } from "./checks/Scheduler.ts";
import { Heartbeats } from "./heartbeats/Heartbeats.ts";
import { Maintenance } from "./maintenance/Maintenance.ts";
import { Notifications } from "./notifications/Notifications.ts";

export const runMinute = Effect.fn("runMinute")(function* (now: number) {
  const scheduler = yield* Scheduler;
  const heartbeats = yield* Heartbeats;
  const maintenance = yield* Maintenance;
  const notifications = yield* Notifications;
  const inMaintenance = yield* maintenance.monitorsIn(now);
  yield* scheduler.runDue(now, inMaintenance);
  yield* heartbeats.markLate(now, inMaintenance);
  yield* notifications.deliverDue(now);
});

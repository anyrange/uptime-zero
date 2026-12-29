// Notification channels and the alerts they send. A status change queues one delivery per
// channel in the same batch as the change (Recorder.ts), as does an expiry alert (Expiry.ts);
// `deliverDue` sends them after the checks in the same cron run. A send the provider may accept
// later is retried with backoff; one it refused for good is dropped.
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import { ChannelNotFound, DeliveryFailed } from "#/contracts/notifications.ts";
import type { Channel, ChannelConfig, ChannelInput } from "#/contracts/notifications.ts";

import { existingMonitorIds } from "../monitors/existing.ts";
import { publicTarget } from "../monitors/publicTarget.ts";
import { chunksForQuery } from "../persistence/chunks.ts";
import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { channels, deliveries, monitorChannels, monitors } from "../persistence/schema.ts";
import { DeliveryUnavailable, refusal } from "./delivery.ts";
import type { AlertEvent } from "./message.ts";
import { buildRequest } from "./providers.ts";

/**
 * Sends per cron run. The run also sends up to `MAX_PROBES_PER_RUN` (32) probe requests, and the free
 * plan allows 50 subrequests per invocation.
 */
export const MAX_DELIVERIES_PER_RUN = 8;
/** After this many failed sends the alert is dropped: by then it is hours old. */
const MAX_ATTEMPTS = 8;
const SEND_TIMEOUT_MS = 10_000;
const USER_AGENT = "UptimeZero/2 (+https://github.com/anyrange/uptime-zero)";
/**
 * How long a run holds the alerts it claimed. Well past `SEND_TIMEOUT_MS`, so the claim outlives
 * the send; an alert whose run died is sent again once it lapses.
 */
const CLAIM_MS = 120_000;
const HOUR = 3_600_000;
/** A Worker's connections at once; a send waiting for one would spend its timeout in the queue. */
const CONCURRENCY = 6;

/** 30 s after the first failure, doubling, at most an hour. */
export const retryDelay = (attempts: number) => Math.min(HOUR, 30_000 * 2 ** (attempts - 1));

type ChannelRow = typeof channels.$inferSelect;

/** What a queued delivery announces; `undefined` for an expiry alert missing what expires. */
const alertEvent = (
  delivery: typeof deliveries.$inferSelect,
  monitor: Extract<AlertEvent, { kind: "status" }>["monitor"],
): AlertEvent | undefined => {
  if (delivery.status !== "expiring") {
    return {
      kind: "status",
      monitor,
      status: delivery.status,
      at: delivery.at,
      cause: delivery.cause,
    };
  }
  return delivery.expiry === null
    ? undefined
    : { kind: "expiring", monitor, expiry: delivery.expiry, at: delivery.at };
};

const toChannel = (row: ChannelRow, monitorIds: ReadonlyArray<string>): Channel => ({
  id: row.id,
  name: row.name,
  config: row.config,
  monitorIds,
  createdAt: row.createdAt,
});

export class Notifications extends Context.Service<
  Notifications,
  {
    readonly list: Effect.Effect<ReadonlyArray<Channel>>;
    readonly create: (input: ChannelInput) => Effect.Effect<Channel>;
    readonly update: (id: string, input: ChannelInput) => Effect.Effect<Channel, ChannelNotFound>;
    readonly remove: (id: string) => Effect.Effect<void, ChannelNotFound>;
    readonly test: (id: string) => Effect.Effect<void, ChannelNotFound | DeliveryFailed>;
    /** Sends the alerts due at `now`, oldest first, at most `MAX_DELIVERIES_PER_RUN`. */
    readonly deliverDue: (now: number) => Effect.Effect<{ readonly sent: number }>;
  }
>()("uptime-zero/notifications/Notifications") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const client = (yield* HttpClient.HttpClient).pipe(
    HttpClient.mapRequest(HttpClientRequest.setHeader("user-agent", USER_AGENT)),
  );

  /**
   * Delivers one alert. Fails with `DeliveryRejected` when the provider refused it for good and with
   * `DeliveryUnavailable` when a later attempt may get through; neither names the request.
   *
   * An alert can go out twice: its answer may be lost, or its run may die before deleting it.
   * Every attempt carries the same `idempotencyKey`, for receivers that drop repeats (Resend does,
   * for a day; a webhook's receiver may).
   */
  const send = Effect.fn("Notifications.send")(
    function* (config: ChannelConfig, event: AlertEvent, idempotencyKey: string) {
      const response = yield* client
        .execute(
          buildRequest(config, event).pipe(
            HttpClientRequest.setHeader("idempotency-key", idempotencyKey),
          ),
        )
        .pipe(
          Effect.mapError(
            () => new DeliveryUnavailable({ reason: `Could not reach ${config.provider}` }),
          ),
        );
      yield* HttpClientResponse.matchStatus(response, {
        "2xx": () => Effect.void,
        orElse: (refused) =>
          refused.text.pipe(
            Effect.orElseSucceed(() => ""),
            Effect.flatMap((body) => Effect.fail(refusal(refused.status, body))),
          ),
      });
    },
    Effect.timeoutOrElse({
      duration: Duration.millis(SEND_TIMEOUT_MS),
      orElse: () =>
        Effect.fail(
          new DeliveryUnavailable({ reason: `No answer within ${SEND_TIMEOUT_MS / 1000} s` }),
        ),
    }),
  );

  const assignments = (channelIds?: ReadonlyArray<string>) =>
    db
      .select()
      .from(monitorChannels)
      .where(channelIds === undefined ? undefined : inArray(monitorChannels.channelId, channelIds))
      .pipe(Effect.orDie);

  const list = Effect.gen(function* () {
    const [rows, links] = yield* Effect.all(
      [db.select().from(channels).orderBy(asc(channels.name)).pipe(Effect.orDie), assignments()],
      { concurrency: "unbounded" },
    );
    return rows.map((row) =>
      toChannel(
        row,
        links.filter((link) => link.channelId === row.id).map((link) => link.monitorId),
      ),
    );
  }).pipe(Effect.withSpan("Notifications.list"));

  const find = Effect.fn("Notifications.find")(function* (id: string) {
    const [row] = yield* db.select().from(channels).where(eq(channels.id, id)).pipe(Effect.orDie);
    if (row === undefined) {
      return yield* new ChannelNotFound({ id });
    }
    return row;
  });

  /** Replaces a channel's monitors in the batch that writes the channel. */
  const assign = (channelId: string, monitorIds: ReadonlyArray<string>): Array<BatchQuery> => [
    db.delete(monitorChannels).where(eq(monitorChannels.channelId, channelId)),
    // Two parameters a row.
    ...chunksForQuery(monitorIds, 2).map((chunk) =>
      db.insert(monitorChannels).values(chunk.map((monitorId) => ({ monitorId, channelId }))),
    ),
  ];

  const create = Effect.fn("Notifications.create")(function* (input: ChannelInput) {
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    const row: ChannelRow = {
      id: crypto.randomUUID(),
      name: input.name,
      config: input.config,
      createdAt: now,
      updatedAt: now,
    };
    yield* batch(db, [db.insert(channels).values(row), ...assign(row.id, monitorIds)]).pipe(
      Effect.orDie,
    );
    return toChannel(row, monitorIds);
  });

  const update = Effect.fn("Notifications.update")(function* (id: string, input: ChannelInput) {
    const existing = yield* find(id);
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    const row: ChannelRow = { ...existing, name: input.name, config: input.config, updatedAt: now };
    yield* batch(db, [
      db
        .update(channels)
        .set({ name: row.name, config: row.config, updatedAt: now })
        .where(eq(channels.id, id)),
      ...assign(id, monitorIds),
    ]).pipe(Effect.orDie);
    return toChannel(row, monitorIds);
  });

  const remove = Effect.fn("Notifications.remove")(function* (id: string) {
    const deleted = yield* db
      .delete(channels)
      .where(eq(channels.id, id))
      .returning({ id: channels.id })
      .pipe(Effect.orDie);
    if (deleted.length === 0) {
      return yield* new ChannelNotFound({ id });
    }
  });

  const test = Effect.fn("Notifications.test")(function* (id: string) {
    const row = yield* find(id);
    const at = yield* Clock.currentTimeMillis;
    const event = { kind: "test", channelName: row.name, at } as const;
    yield* send(row.config, event, crypto.randomUUID()).pipe(
      Effect.mapError((error) => new DeliveryFailed({ reason: error.reason })),
    );
  });

  const deliverDue = Effect.fn("Notifications.deliverDue")(function* (now: number) {
    const due = yield* db
      .select({
        delivery: deliveries,
        config: channels.config,
        monitor: {
          id: monitors.id,
          name: monitors.name,
          // A heartbeat's row holds no URL (`monitors/rows.ts`).
          url: sql<string | null>`case when ${monitors.type} = 'http' then ${monitors.url} end`,
        },
      })
      .from(deliveries)
      .innerJoin(channels, eq(channels.id, deliveries.channelId))
      .innerJoin(monitors, eq(monitors.id, deliveries.monitorId))
      .where(lte(deliveries.nextAttemptAt, now))
      .orderBy(asc(deliveries.nextAttemptAt))
      .limit(MAX_DELIVERIES_PER_RUN);
    if (due.length === 0) {
      return { sent: 0 };
    }
    // Claim them before sending: a run with retried probes can outlast the minute, and the next
    // run must not send them again. Only the rows still due are claimed, so two runs never share
    // one. The claim counts from the clock, not `now`, since this run may start minutes late.
    const claimedUntil = (yield* Clock.currentTimeMillis) + CLAIM_MS;
    const claimed = yield* db
      .update(deliveries)
      .set({ nextAttemptAt: claimedUntil })
      .where(
        and(
          inArray(
            deliveries.id,
            due.map(({ delivery }) => delivery.id),
          ),
          lte(deliveries.nextAttemptAt, now),
        ),
      )
      .returning({ id: deliveries.id });
    const claimedIds = new Set(claimed.map((row) => row.id));

    const outcomes = yield* Effect.forEach(
      due.filter(({ delivery }) => claimedIds.has(delivery.id)),
      ({ delivery, config, monitor }) => {
        const done = db.delete(deliveries).where(eq(deliveries.id, delivery.id));
        const event = alertEvent(delivery, {
          ...monitor,
          url: monitor.url === null ? null : publicTarget(monitor.url),
        });
        if (event === undefined) {
          return Effect.logError("Dropped an expiry alert without its expiry", {
            deliveryId: delivery.id,
          }).pipe(Effect.andThen(done), Effect.as(false), Effect.orDie);
        }
        // The channel's id sets apart installs that share a provider account.
        return send(config, event, `${delivery.channelId}/${delivery.id}`).pipe(
          Effect.andThen(done),
          Effect.as(true),
          Effect.catchTags({
            DeliveryRejected: (error) =>
              Effect.logWarning("Dropped an alert the provider rejected", {
                deliveryId: delivery.id,
                reason: error.reason,
              }).pipe(Effect.andThen(done), Effect.as(false)),
            DeliveryUnavailable: (error) => {
              const attempts = delivery.attempts + 1;
              if (attempts >= MAX_ATTEMPTS) {
                return Effect.logWarning("Dropped an alert after repeated failures", {
                  deliveryId: delivery.id,
                  reason: error.reason,
                }).pipe(Effect.andThen(done), Effect.as(false));
              }
              return Effect.logInfo("Alert will be retried", {
                deliveryId: delivery.id,
                attempts,
                reason: error.reason,
              }).pipe(
                Effect.andThen(
                  db
                    .update(deliveries)
                    .set({ attempts, nextAttemptAt: now + retryDelay(attempts) })
                    .where(eq(deliveries.id, delivery.id)),
                ),
                Effect.as(false),
              );
            },
          }),
          // A database failure for one alert must not stop the others; it is sent again once
          // its claim lapses.
          Effect.catchCause((cause) =>
            Effect.logError("Failed to deliver an alert", {
              deliveryId: delivery.id,
              cause: Cause.pretty(cause),
            }).pipe(Effect.as(false)),
          ),
        );
      },
      { concurrency: CONCURRENCY },
    );
    return { sent: outcomes.filter(Boolean).length };
  }, Effect.orDie);

  return Notifications.of({ list, create, update, remove, test, deliverDue });
});

export const layer = Layer.effect(Notifications, make);

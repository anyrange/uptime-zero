// Incidents: the admin opens one, posts updates to its timeline until it is resolved, and the
// status pages listing one of its monitors show it. How an update moves the incident is a pure
// rule (`incident.ts`).
import { desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { IncidentNotFound } from "#/contracts/incidents.ts";
import type {
  Incident,
  IncidentInput,
  IncidentSummary,
  IncidentUpdate,
  IncidentUpdateInput,
  NewIncident,
} from "#/contracts/incidents.ts";

import { existingMonitorIds } from "../monitors/existing.ts";
import { chunksForQuery } from "../persistence/chunks.ts";
import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { incidentMonitors, incidents, incidentUpdates } from "../persistence/schema.ts";
import { afterUpdate } from "./incident.ts";

/** Incidents the admin's list shows, newest first. */
const LISTED_INCIDENTS = 100;

type IncidentRow = typeof incidents.$inferSelect;
type UpdateRow = typeof incidentUpdates.$inferSelect;

const toSummary = (row: IncidentRow, monitorIds: ReadonlyArray<string>): IncidentSummary => ({
  id: row.id,
  title: row.title,
  impact: row.impact,
  state: row.state,
  postmortemUrl: row.postmortemUrl,
  startedAt: row.startedAt,
  resolvedAt: row.resolvedAt,
  monitorIds,
});

const toUpdate = (row: UpdateRow): IncidentUpdate => ({
  id: row.id,
  state: row.state,
  message: row.message,
  createdAt: row.createdAt,
});

const monitorIdsOf = (
  links: ReadonlyArray<{ readonly incidentId: string; readonly monitorId: string }>,
  incidentId: string,
) => links.filter((link) => link.incidentId === incidentId).map((link) => link.monitorId);

/** An incident a status page may show: open, or resolved recently. */
export interface ShownIncident {
  readonly incident: IncidentSummary;
  /** Newest first; only an open incident's. */
  readonly updates: ReadonlyArray<IncidentUpdate>;
}

export class Incidents extends Context.Service<
  Incidents,
  {
    readonly list: Effect.Effect<ReadonlyArray<IncidentSummary>>;
    readonly get: (id: string) => Effect.Effect<Incident, IncidentNotFound>;
    readonly create: (input: NewIncident) => Effect.Effect<Incident>;
    readonly update: (
      id: string,
      input: IncidentInput,
    ) => Effect.Effect<Incident, IncidentNotFound>;
    readonly postUpdate: (
      id: string,
      update: IncidentUpdateInput,
    ) => Effect.Effect<Incident, IncidentNotFound>;
    readonly remove: (id: string) => Effect.Effect<void, IncidentNotFound>;
    /**
     * Incidents open, or resolved since `since`, with an open one's updates. Reads those incidents
     * through the `resolvedAt` index and their links, never older history.
     */
    readonly shown: (since: number) => Effect.Effect<ReadonlyArray<ShownIncident>>;
  }
>()("uptime-zero/incidents/Incidents") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  /**
   * The monitor links of the incidents matching `where`. A join rather than a list of ids, which
   * D1 would cap at 100 bound parameters.
   */
  const linksWhere = (where: SQL | undefined) =>
    db
      .select({ incidentId: incidentMonitors.incidentId, monitorId: incidentMonitors.monitorId })
      .from(incidentMonitors)
      .innerJoin(incidents, eq(incidents.id, incidentMonitors.incidentId))
      .where(where)
      .pipe(Effect.orDie);

  const list = Effect.gen(function* () {
    const latest = db
      .select({ id: incidents.id })
      .from(incidents)
      .orderBy(desc(incidents.startedAt))
      .limit(LISTED_INCIDENTS);
    const [rows, links] = yield* Effect.all(
      [
        db.select().from(incidents).where(inArray(incidents.id, latest)).pipe(Effect.orDie),
        linksWhere(inArray(incidents.id, latest)),
      ],
      { concurrency: "unbounded" },
    );
    return rows
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((row) => toSummary(row, monitorIdsOf(links, row.id)));
  }).pipe(Effect.withSpan("Incidents.list"));

  const find = Effect.fn("Incidents.find")(function* (id: string) {
    const [row] = yield* db.select().from(incidents).where(eq(incidents.id, id)).pipe(Effect.orDie);
    if (row === undefined) {
      return yield* new IncidentNotFound();
    }
    return row;
  });

  const get = Effect.fn("Incidents.get")(function* (id: string) {
    const row = yield* find(id);
    const [links, updates] = yield* Effect.all(
      [
        linksWhere(eq(incidents.id, id)),
        db
          .select()
          .from(incidentUpdates)
          .where(eq(incidentUpdates.incidentId, id))
          .orderBy(desc(incidentUpdates.createdAt))
          .pipe(Effect.orDie),
      ],
      { concurrency: "unbounded" },
    );
    return { ...toSummary(row, monitorIdsOf(links, id)), updates: updates.map(toUpdate) };
  });

  /** Replaces an incident's monitors in the batch that writes the incident. */
  const assign = (incidentId: string, monitorIds: ReadonlyArray<string>): Array<BatchQuery> => [
    db.delete(incidentMonitors).where(eq(incidentMonitors.incidentId, incidentId)),
    // Two parameters a row.
    ...chunksForQuery(monitorIds, 2).map((chunk) =>
      db.insert(incidentMonitors).values(chunk.map((monitorId) => ({ incidentId, monitorId }))),
    ),
  ];

  const create = Effect.fn("Incidents.create")(function* (input: NewIncident) {
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    const row: IncidentRow = {
      id: crypto.randomUUID(),
      title: input.title,
      impact: input.impact,
      postmortemUrl: input.postmortemUrl,
      ...afterUpdate({ resolvedAt: null }, input.update, now),
      startedAt: now,
      updatedAt: now,
    };
    const update: UpdateRow = {
      ...input.update,
      id: crypto.randomUUID(),
      incidentId: row.id,
      createdAt: now,
    };
    yield* batch(db, [
      db.insert(incidents).values(row),
      db.insert(incidentUpdates).values(update),
      ...assign(row.id, monitorIds),
    ]).pipe(Effect.orDie);
    return { ...toSummary(row, monitorIds), updates: [toUpdate(update)] };
  });

  const update = Effect.fn("Incidents.update")(function* (id: string, input: IncidentInput) {
    yield* find(id);
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    yield* batch(db, [
      db
        .update(incidents)
        .set({
          title: input.title,
          impact: input.impact,
          postmortemUrl: input.postmortemUrl,
          updatedAt: now,
        })
        .where(eq(incidents.id, id)),
      ...assign(id, monitorIds),
    ]).pipe(Effect.orDie);
    return yield* get(id);
  });

  const postUpdate = Effect.fn("Incidents.postUpdate")(function* (
    id: string,
    update: IncidentUpdateInput,
  ) {
    const row = yield* find(id);
    const now = yield* Clock.currentTimeMillis;
    yield* batch(db, [
      db.insert(incidentUpdates).values({
        ...update,
        id: crypto.randomUUID(),
        incidentId: id,
        createdAt: now,
      }),
      db
        .update(incidents)
        .set({ ...afterUpdate(row, update, now), updatedAt: now })
        .where(eq(incidents.id, id)),
    ]).pipe(Effect.orDie);
    return yield* get(id);
  });

  const remove = Effect.fn("Incidents.remove")(function* (id: string) {
    const deleted = yield* db
      .delete(incidents)
      .where(eq(incidents.id, id))
      .returning({ id: incidents.id })
      .pipe(Effect.orDie);
    if (deleted.length === 0) {
      return yield* new IncidentNotFound();
    }
  });

  const shown = Effect.fn("Incidents.shown")(function* (since: number) {
    const recent = or(isNull(incidents.resolvedAt), gte(incidents.resolvedAt, since));
    const [rows, links, updates] = yield* Effect.all(
      [
        db
          .select()
          .from(incidents)
          .where(recent)
          .orderBy(desc(incidents.startedAt))
          .pipe(Effect.orDie),
        linksWhere(recent),
        db
          .select({
            id: incidentUpdates.id,
            incidentId: incidentUpdates.incidentId,
            state: incidentUpdates.state,
            message: incidentUpdates.message,
            createdAt: incidentUpdates.createdAt,
          })
          .from(incidentUpdates)
          .innerJoin(incidents, eq(incidents.id, incidentUpdates.incidentId))
          .where(isNull(incidents.resolvedAt))
          .orderBy(desc(incidentUpdates.createdAt))
          .pipe(Effect.orDie),
      ],
      { concurrency: "unbounded" },
    );
    return rows.map((row) => ({
      incident: toSummary(row, monitorIdsOf(links, row.id)),
      updates: updates.filter((update) => update.incidentId === row.id).map(toUpdate),
    }));
  });

  return Incidents.of({ list, get, create, update, postUpdate, remove, shown });
});

export const layer = Layer.effect(Incidents, make);

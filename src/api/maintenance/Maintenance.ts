// Maintenance windows: the admin schedules them; the minute cron and heartbeat pings ask which
// monitors are in one, and status pages show the ones going on or coming up. When a window is on
// is a pure rule (`schedule.ts`).
import { desc, eq, gt, isNull, or } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { MaintenanceNotFound } from "#/contracts/maintenance.ts";
import type { MaintenanceInput, MaintenanceWindow, Occurrence } from "#/contracts/maintenance.ts";

import { existingMonitorIds } from "../monitors/existing.ts";
import { chunksForQuery } from "../persistence/chunks.ts";
import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { maintenanceMonitors, maintenanceWindows } from "../persistence/schema.ts";
import { endsAtColumn, monitorsInMaintenance, nextOccurrence } from "./schedule.ts";

type WindowRow = typeof maintenanceWindows.$inferSelect;

/** A window that has not ended, with its next occurrence and monitors. */
export interface CurrentWindow {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly next: Occurrence;
  readonly monitorIds: ReadonlyArray<string>;
}

const toWindow = (
  row: WindowRow,
  monitorIds: ReadonlyArray<string>,
  now: number,
): MaintenanceWindow => ({
  id: row.id,
  title: row.title,
  description: row.description,
  schedule: row.schedule,
  monitorIds,
  createdAt: row.createdAt,
  next: nextOccurrence(row.schedule, now) ?? null,
});

/** The row columns a window's settings write. */
const columns = (input: MaintenanceInput) => ({
  title: input.title,
  description: input.description,
  schedule: input.schedule,
  endsAt: endsAtColumn(input.schedule),
});

export class Maintenance extends Context.Service<
  Maintenance,
  {
    readonly list: Effect.Effect<ReadonlyArray<MaintenanceWindow>>;
    readonly create: (input: MaintenanceInput) => Effect.Effect<MaintenanceWindow>;
    readonly update: (
      id: string,
      input: MaintenanceInput,
    ) => Effect.Effect<MaintenanceWindow, MaintenanceNotFound>;
    readonly remove: (id: string) => Effect.Effect<void, MaintenanceNotFound>;
    /**
     * Windows with monitors that have not ended at `now`, with their current or next occurrence.
     * One query, reading only those windows through the `endsAt` index.
     */
    readonly current: (now: number) => Effect.Effect<ReadonlyArray<CurrentWindow>>;
    /** The monitors in a window that is on at `now`. */
    readonly monitorsIn: (now: number) => Effect.Effect<ReadonlySet<string>>;
  }
>()("uptime-zero/maintenance/Maintenance") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  const list = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const [rows, links] = yield* Effect.all(
      [
        db.select().from(maintenanceWindows).orderBy(desc(maintenanceWindows.createdAt)),
        db.select().from(maintenanceMonitors),
      ],
      { concurrency: "unbounded" },
    );
    return rows.map((row) =>
      toWindow(
        row,
        links.filter((link) => link.windowId === row.id).map((link) => link.monitorId),
        now,
      ),
    );
  }).pipe(Effect.orDie, Effect.withSpan("Maintenance.list"));

  /** Replaces a window's monitors in the batch that writes the window. */
  const assign = (windowId: string, monitorIds: ReadonlyArray<string>): Array<BatchQuery> => [
    db.delete(maintenanceMonitors).where(eq(maintenanceMonitors.windowId, windowId)),
    // Two parameters a row.
    ...chunksForQuery(monitorIds, 2).map((chunk) =>
      db.insert(maintenanceMonitors).values(chunk.map((monitorId) => ({ windowId, monitorId }))),
    ),
  ];

  const create = Effect.fn("Maintenance.create")(function* (input: MaintenanceInput) {
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    const row: WindowRow = {
      ...columns(input),
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    yield* batch(db, [
      db.insert(maintenanceWindows).values(row),
      ...assign(row.id, monitorIds),
    ]).pipe(Effect.orDie);
    return toWindow(row, monitorIds, now);
  });

  const update = Effect.fn("Maintenance.update")(function* (id: string, input: MaintenanceInput) {
    const [existing] = yield* db
      .select()
      .from(maintenanceWindows)
      .where(eq(maintenanceWindows.id, id))
      .pipe(Effect.orDie);
    if (existing === undefined) {
      return yield* new MaintenanceNotFound();
    }
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    const row: WindowRow = { ...existing, ...columns(input), updatedAt: now };
    yield* batch(db, [
      db
        .update(maintenanceWindows)
        .set({ ...columns(input), updatedAt: now })
        .where(eq(maintenanceWindows.id, id)),
      ...assign(id, monitorIds),
    ]).pipe(Effect.orDie);
    return toWindow(row, monitorIds, now);
  });

  const remove = Effect.fn("Maintenance.remove")(function* (id: string) {
    const deleted = yield* db
      .delete(maintenanceWindows)
      .where(eq(maintenanceWindows.id, id))
      .returning({ id: maintenanceWindows.id })
      .pipe(Effect.orDie);
    if (deleted.length === 0) {
      return yield* new MaintenanceNotFound();
    }
  });

  /** Each link of a window that has not ended: one row per window and monitor. */
  const currentLinks = (now: number) =>
    db
      .select({
        id: maintenanceWindows.id,
        title: maintenanceWindows.title,
        description: maintenanceWindows.description,
        schedule: maintenanceWindows.schedule,
        monitorId: maintenanceMonitors.monitorId,
      })
      .from(maintenanceWindows)
      .innerJoin(maintenanceMonitors, eq(maintenanceMonitors.windowId, maintenanceWindows.id))
      .where(or(isNull(maintenanceWindows.endsAt), gt(maintenanceWindows.endsAt, now)))
      .pipe(Effect.orDie);

  const current = Effect.fn("Maintenance.current")(function* (now: number) {
    const links = yield* currentLinks(now);
    const windows = new Map<string, CurrentWindow & { monitorIds: Array<string> }>();
    for (const link of links) {
      const known = windows.get(link.id);
      if (known !== undefined) {
        known.monitorIds.push(link.monitorId);
        continue;
      }
      const next = nextOccurrence(link.schedule, now);
      if (next !== undefined) {
        windows.set(link.id, {
          id: link.id,
          title: link.title,
          description: link.description,
          next,
          monitorIds: [link.monitorId],
        });
      }
    }
    return [...windows.values()].sort((a, b) => a.next.startsAt - b.next.startsAt);
  });

  const monitorsIn = Effect.fn("Maintenance.monitorsIn")(function* (now: number) {
    return monitorsInMaintenance(yield* currentLinks(now), now);
  });

  return Maintenance.of({ list, create, update, remove, current, monitorsIn });
});

export const layer = Layer.effect(Maintenance, make);

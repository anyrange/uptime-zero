// Status pages: the admin creates them and picks their monitors; anyone can read an enabled one by
// its slug. The public view carries names and states only, never a URL or an error, and the
// incidents and maintenance of its monitors.
import { and, asc, eq, ne } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import {
  MAX_PAST_INCIDENTS,
  STATUS_PAGE_DAYS,
  StatusPageNotFound,
  StatusPageSlugTaken,
} from "#/contracts/status.ts";
import type {
  ActiveStatusIncident,
  PublicStatusPage,
  StatusMaintenance,
  StatusPage,
  StatusPageInput,
} from "#/contracts/status.ts";
import type { MonitorStatus } from "#/contracts/monitors.ts";

import { DAY, uptime } from "../checks/rollup.ts";
import { Rollups } from "../checks/Rollups.ts";
import { Incidents } from "../incidents/Incidents.ts";
import { Maintenance } from "../maintenance/Maintenance.ts";
import { existingMonitorIds } from "../monitors/existing.ts";
import { chunksForQuery } from "../persistence/chunks.ts";
import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { monitors, statusPageMonitors, statusPages } from "../persistence/schema.ts";

type PageRow = typeof statusPages.$inferSelect;

/** What a page shows now, without history: what its feed, badge and summary are made from. */
export interface StatusSnapshot {
  readonly slug: string;
  readonly name: string;
  readonly generatedAt: number;
  readonly monitors: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly status: MonitorStatus;
    readonly paused: boolean;
  }>;
  /** Open incidents and those resolved in the last {@link STATUS_PAGE_DAYS} days, newest first. */
  readonly incidents: ReadonlyArray<ActiveStatusIncident>;
  /** Going on now, then coming up, soonest first. */
  readonly maintenance: ReadonlyArray<StatusMaintenance>;
}

const toStatusPage = (row: PageRow, monitorIds: ReadonlyArray<string>): StatusPage => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  enabled: row.enabled,
  logo: row.logo,
  showPoweredBy: row.showPoweredBy,
  monitorIds,
  createdAt: row.createdAt,
});

export class StatusPages extends Context.Service<
  StatusPages,
  {
    readonly list: Effect.Effect<ReadonlyArray<StatusPage>>;
    readonly create: (input: StatusPageInput) => Effect.Effect<StatusPage, StatusPageSlugTaken>;
    readonly update: (
      id: string,
      input: StatusPageInput,
    ) => Effect.Effect<StatusPage, StatusPageNotFound | StatusPageSlugTaken>;
    readonly remove: (id: string) => Effect.Effect<void, StatusPageNotFound>;
    /** An enabled page by its slug, with each listed monitor's daily history. */
    readonly view: (slug: string) => Effect.Effect<PublicStatusPage, StatusPageNotFound>;
    /** An enabled page's state now, for its feed, badge and summary: no history to read. */
    readonly snapshot: (slug: string) => Effect.Effect<StatusSnapshot, StatusPageNotFound>;
  }
>()("uptime-zero/status/StatusPages") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const rollups = yield* Rollups;
  const incidents = yield* Incidents;
  const maintenance = yield* Maintenance;

  const list = Effect.gen(function* () {
    const [rows, links] = yield* Effect.all(
      [
        db.select().from(statusPages).orderBy(asc(statusPages.name)),
        db.select().from(statusPageMonitors),
      ],
      { concurrency: "unbounded" },
    ).pipe(Effect.orDie);
    return rows.map((row) =>
      toStatusPage(
        row,
        links.filter((link) => link.pageId === row.id).map((link) => link.monitorId),
      ),
    );
  }).pipe(Effect.withSpan("StatusPages.list"));

  /** Fails when a page other than `exceptId` already uses `slug`. */
  const ensureSlugFree = Effect.fn("StatusPages.ensureSlugFree")(function* (
    slug: string,
    exceptId?: string,
  ) {
    const [taken] = yield* db
      .select({ id: statusPages.id })
      .from(statusPages)
      .where(
        and(
          eq(statusPages.slug, slug),
          exceptId === undefined ? undefined : ne(statusPages.id, exceptId),
        ),
      )
      .pipe(Effect.orDie);
    if (taken !== undefined) {
      return yield* new StatusPageSlugTaken({ slug });
    }
  });

  /** Replaces a page's monitors in the batch that writes the page. */
  const assign = (pageId: string, monitorIds: ReadonlyArray<string>): Array<BatchQuery> => [
    db.delete(statusPageMonitors).where(eq(statusPageMonitors.pageId, pageId)),
    // Two parameters a row.
    ...chunksForQuery(monitorIds, 2).map((chunk) =>
      db.insert(statusPageMonitors).values(chunk.map((monitorId) => ({ pageId, monitorId }))),
    ),
  ];

  const create = Effect.fn("StatusPages.create")(function* (input: StatusPageInput) {
    yield* ensureSlugFree(input.slug);
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    const { monitorIds: _, ...fields } = input;
    const row: PageRow = { ...fields, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
    yield* batch(db, [db.insert(statusPages).values(row), ...assign(row.id, monitorIds)]).pipe(
      Effect.orDie,
    );
    return toStatusPage(row, monitorIds);
  });

  const update = Effect.fn("StatusPages.update")(function* (id: string, input: StatusPageInput) {
    const [existing] = yield* db
      .select()
      .from(statusPages)
      .where(eq(statusPages.id, id))
      .pipe(Effect.orDie);
    if (existing === undefined) {
      return yield* new StatusPageNotFound();
    }
    yield* ensureSlugFree(input.slug, id);
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitorIds(db, input.monitorIds);
    const { monitorIds: _, ...fields } = input;
    const row: PageRow = { ...existing, ...fields, updatedAt: now };
    yield* batch(db, [
      db
        .update(statusPages)
        .set({ ...fields, updatedAt: now })
        .where(eq(statusPages.id, id)),
      ...assign(id, monitorIds),
    ]).pipe(Effect.orDie);
    return toStatusPage(row, monitorIds);
  });

  const remove = Effect.fn("StatusPages.remove")(function* (id: string) {
    const deleted = yield* db
      .delete(statusPages)
      .where(eq(statusPages.id, id))
      .returning({ id: statusPages.id })
      .pipe(Effect.orDie);
    if (deleted.length === 0) {
      return yield* new StatusPageNotFound();
    }
  });

  /**
   * An enabled page's monitors, incidents and maintenance, without history. The monitor rows carry
   * today's counts, so `view` adds history without reading them again.
   */
  const load = Effect.fn("StatusPages.load")(function* (slug: string) {
    const [page] = yield* db
      .select()
      .from(statusPages)
      .where(and(eq(statusPages.slug, slug), eq(statusPages.enabled, true)))
      .pipe(Effect.orDie);
    if (page === undefined) {
      return yield* new StatusPageNotFound();
    }
    const now = yield* Clock.currentTimeMillis;
    const since = now - (STATUS_PAGE_DAYS - 1) * DAY;
    const [rows, shown, windows] = yield* Effect.all(
      [
        db
          .select({
            id: monitors.id,
            name: monitors.name,
            status: monitors.status,
            paused: monitors.paused,
            countedDay: monitors.countedDay,
            dayTotal: monitors.dayTotal,
            dayUp: monitors.dayUp,
            dayDegraded: monitors.dayDegraded,
            dayMaintenance: monitors.dayMaintenance,
          })
          .from(statusPageMonitors)
          .innerJoin(monitors, eq(monitors.id, statusPageMonitors.monitorId))
          .where(eq(statusPageMonitors.pageId, page.id))
          .orderBy(asc(monitors.name))
          .pipe(Effect.orDie),
        incidents.shown(since),
        maintenance.current(now),
      ],
      { concurrency: "unbounded" },
    );
    // Only this page's monitors, by name: another page's stay private.
    const names = new Map(rows.map((row) => [row.id, row.name]));
    const listed = (monitorIds: ReadonlyArray<string>) =>
      monitorIds.flatMap((id) => {
        const name = names.get(id);
        return name === undefined ? [] : [name];
      });
    const snapshot: StatusSnapshot = {
      slug: page.slug,
      name: page.name,
      generatedAt: now,
      monitors: rows.map(({ id, name, status, paused }) => ({ id, name, status, paused })),
      incidents: shown.flatMap(({ incident, updates }) => {
        const affected = listed(incident.monitorIds);
        if (affected.length === 0) {
          return [];
        }
        const { monitorIds: _, ...fields } = incident;
        return [
          {
            ...fields,
            monitors: affected,
            updates: updates.map(({ state, message, createdAt }) => ({
              state,
              message,
              createdAt,
            })),
          },
        ];
      }),
      maintenance: windows.flatMap((window) => {
        const affected = listed(window.monitorIds);
        return affected.length === 0
          ? []
          : [
              {
                id: window.id,
                title: window.title,
                description: window.description,
                startsAt: window.next.startsAt,
                endsAt: window.next.endsAt,
                monitors: affected,
              },
            ];
      }),
    };
    return { page, rows, since, snapshot };
  });

  const snapshot = (slug: string) => load(slug).pipe(Effect.map((loaded) => loaded.snapshot));

  const view = Effect.fn("StatusPages.view")(function* (slug: string) {
    const { page, rows, since, snapshot } = yield* load(slug);
    const days = yield* rollups.days(rows, since);
    return {
      name: page.name,
      logo: page.logo,
      showPoweredBy: page.showPoweredBy,
      generatedAt: snapshot.generatedAt,
      activeIncidents: snapshot.incidents.filter((incident) => incident.resolvedAt === null),
      pastIncidents: snapshot.incidents
        .filter((incident) => incident.resolvedAt !== null)
        .slice(0, MAX_PAST_INCIDENTS)
        .map(({ updates: _, ...incident }) => incident),
      maintenance: snapshot.maintenance,
      monitors: snapshot.monitors.map((monitor) => {
        const history = days
          .filter((day) => day.monitorId === monitor.id)
          .map(({ day, total, up, degraded, maintenance: inMaintenance }) => ({
            day,
            total,
            up,
            degraded,
            maintenance: inMaintenance,
          }));
        return { ...monitor, uptime: uptime(history), days: history };
      }),
    };
  });

  return StatusPages.of({ list, create, update, remove, view, snapshot });
});

export const layer = Layer.effect(StatusPages, make);

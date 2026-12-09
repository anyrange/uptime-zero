// Status pages: the admin creates them and picks their monitors; anyone can read an enabled one by
// its slug. The public view carries names and states only, never a URL or an error.
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { STATUS_PAGE_DAYS, StatusPageNotFound, StatusPageSlugTaken } from "#/contracts/status.ts";
import type { PublicStatusPage, StatusPage, StatusPageInput } from "#/contracts/status.ts";

import { DAY, uptime } from "../checks/rollup.ts";
import { Rollups } from "../checks/Rollups.ts";
import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { monitors, statusPageMonitors, statusPages } from "../persistence/schema.ts";

type PageRow = typeof statusPages.$inferSelect;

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
  }
>()("uptime-zero/status/StatusPages") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const rollups = yield* Rollups;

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

  /** The monitor ids in `ids` that exist: a monitor deleted while the form was open is skipped. */
  const existingMonitors = (ids: ReadonlyArray<string>) =>
    ids.length === 0
      ? Effect.succeed<ReadonlyArray<string>>([])
      : db
          .select({ id: monitors.id })
          .from(monitors)
          .where(inArray(monitors.id, ids))
          .pipe(
            Effect.map((rows) => rows.map((row) => row.id)),
            Effect.orDie,
          );

  /** Replaces a page's monitors in the batch that writes the page. */
  const assign = (pageId: string, monitorIds: ReadonlyArray<string>): Array<BatchQuery> => [
    db.delete(statusPageMonitors).where(eq(statusPageMonitors.pageId, pageId)),
    ...(monitorIds.length === 0
      ? []
      : [
          db
            .insert(statusPageMonitors)
            .values(monitorIds.map((monitorId) => ({ pageId, monitorId }))),
        ]),
  ];

  const create = Effect.fn("StatusPages.create")(function* (input: StatusPageInput) {
    yield* ensureSlugFree(input.slug);
    const now = yield* Clock.currentTimeMillis;
    const monitorIds = yield* existingMonitors(input.monitorIds);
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
    const monitorIds = yield* existingMonitors(input.monitorIds);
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

  const view = Effect.fn("StatusPages.view")(function* (slug: string) {
    const [page] = yield* db
      .select()
      .from(statusPages)
      .where(and(eq(statusPages.slug, slug), eq(statusPages.enabled, true)))
      .pipe(Effect.orDie);
    if (page === undefined) {
      return yield* new StatusPageNotFound();
    }
    const now = yield* Clock.currentTimeMillis;
    const rows = yield* db
      .select({
        id: monitors.id,
        name: monitors.name,
        status: monitors.status,
        paused: monitors.paused,
        countedDay: monitors.countedDay,
        dayTotal: monitors.dayTotal,
        dayUp: monitors.dayUp,
        dayDegraded: monitors.dayDegraded,
      })
      .from(statusPageMonitors)
      .innerJoin(monitors, eq(monitors.id, statusPageMonitors.monitorId))
      .where(eq(statusPageMonitors.pageId, page.id))
      .orderBy(asc(monitors.name))
      .pipe(Effect.orDie);
    const days = yield* rollups.days(rows, now - (STATUS_PAGE_DAYS - 1) * DAY);
    return {
      name: page.name,
      logo: page.logo,
      showPoweredBy: page.showPoweredBy,
      generatedAt: now,
      monitors: rows.map((row) => {
        const history = days
          .filter((day) => day.monitorId === row.id)
          .map(({ day, total, up, degraded }) => ({ day, total, up, degraded }));
        return {
          id: row.id,
          name: row.name,
          status: row.status,
          paused: row.paused,
          uptime: uptime(history),
          days: history,
        };
      }),
    };
  });

  return StatusPages.of({ list, create, update, remove, view });
});

export const layer = Layer.effect(StatusPages, make);

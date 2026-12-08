// Installation-wide settings: one row, created on the first save.
import { eq } from "drizzle-orm";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { DEFAULT_SETTINGS } from "#/contracts/settings.ts";
import type { Settings as SettingsValue } from "#/contracts/settings.ts";

import { Db } from "../persistence/Database.ts";
import { settings } from "../persistence/schema.ts";

const ROW_ID = 1;

export class Settings extends Context.Service<
  Settings,
  {
    readonly get: Effect.Effect<SettingsValue>;
    readonly update: (value: SettingsValue) => Effect.Effect<SettingsValue>;
  }
>()("uptime-zero/settings/Settings") {}

const make = Effect.gen(function* () {
  const db = yield* Db;

  const get = Effect.gen(function* () {
    const [row] = yield* db.select().from(settings).where(eq(settings.id, ROW_ID));
    if (row === undefined) {
      return DEFAULT_SETTINGS;
    }
    return {
      checkRetentionDays: row.checkRetentionDays,
      incidentRetentionDays: row.incidentRetentionDays,
    };
  }).pipe(Effect.orDie, Effect.withSpan("Settings.get"));

  const update = Effect.fn("Settings.update")(function* (value: SettingsValue) {
    const now = yield* Clock.currentTimeMillis;
    yield* db
      .insert(settings)
      .values({ id: ROW_ID, ...value, updatedAt: now })
      .onConflictDoUpdate({ target: settings.id, set: { ...value, updatedAt: now } })
      .pipe(Effect.orDie);
    return value;
  });

  return Settings.of({ get, update });
});

export const layer = Layer.effect(Settings, make);

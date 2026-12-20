// The whole deployment: the D1 database and the one Worker that serves the app, its API and its
// crons (src/api/App.ts). `vp run deploy` deploys it, `vp run dev` runs it locally.
//
// State lives in the Cloudflare account itself (`Cloudflare.state()`), so CI and a maintainer's
// machine see the same deployment. Each stage (`--stage`, default `dev_$USER`) is its own copy.
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Drizzle from "@alchemy.run/drizzle";
import * as Alchemy from "alchemy";
import { Dev } from "alchemy/Command";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import App from "./src/api/App.ts";

export default Alchemy.Stack(
  "UptimeZero",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), Drizzle.providers()),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const app = yield* App;
    // Under `alchemy dev` only (a no-op on deploy): the Vite dev server, for live reload. It
    // forwards /rpc/ and /auth/* to the local Worker (vite.config.ts).
    const vite = yield* Dev("Vite", { command: "vp dev", env: { APP_URL: app.url } });
    return { url: app.url, dev: vite.url };
  }),
);

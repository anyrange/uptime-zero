import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import * as HttpRouter from "effect/http/HttpRouter";

import { CloudflareAccess } from "./CloudflareAccess.ts";
import { layerRoutes } from "./http.ts";
import * as Session from "./Session.ts";

const { handler } = HttpRouter.toWebHandler(
  layerRoutes(() => Effect.succeed(true)).pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.effect(
          Session.Session,
          Session.make({ secret: Redacted.make("secret"), password: Redacted.make("hunter2") }),
        ),
        Layer.succeed(
          CloudflareAccess,
          CloudflareAccess.of({
            get: Effect.succeed(null),
            set: Effect.succeed,
            admits: () => Effect.succeed(false),
          }),
        ),
      ),
    ),
  ),
  { disableLogger: true },
);

const sessionCookie = async (origin: string) => {
  const response = await handler(
    new Request(`${origin}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "hunter2" }),
    }),
  );
  expect(response.status).toBe(204);
  return response.headers.get("set-cookie");
};

it("keeps the session cookie to https, except on a plain http dev server", async () => {
  expect(await sessionCookie("https://status.example.com")).toMatch(/; Secure/);
  expect(await sessionCookie("http://localhost:5173")).not.toMatch(/; Secure/);
});

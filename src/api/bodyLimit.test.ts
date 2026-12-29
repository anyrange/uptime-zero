import { expect, it } from "@effect/vitest";
import * as ByteSize from "effect/ByteSize";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

import { limitBody } from "./bodyLimit.ts";

const readBody = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  return HttpServerResponse.text(yield* request.text.pipe(Effect.orElseSucceed(() => "refused")));
});

const { handler } = HttpRouter.toWebHandler(
  Layer.mergeAll(
    HttpRouter.middleware(limitBody(ByteSize.bytes(8)), { global: true }),
    HttpRouter.add("POST", "/any", readBody),
    HttpRouter.add("POST", "/small", readBody.pipe(limitBody(ByteSize.bytes(4)))),
  ),
  { disableLogger: true },
);

const post = (path: string, body: string, headers: Record<string, string> = {}) =>
  handler(new Request(`http://localhost${path}`, { method: "POST", body, headers }));

it("reads bodies up to the limit, a route's own limit first", async () => {
  expect(await (await post("/any", "12345678")).text()).toBe("12345678");
  expect(await (await post("/small", "1234")).text()).toBe("1234");
  // No content-length: the body is refused while it is read.
  expect(await (await post("/any", "123456789")).text()).toBe("refused");
  expect(await (await post("/small", "12345")).text()).toBe("refused");
});

it("answers 413 to a body declared over the limit", async () => {
  expect((await post("/any", "123456789", { "content-length": "9" })).status).toBe(413);
  expect((await post("/small", "12345", { "content-length": "5" })).status).toBe(413);
});

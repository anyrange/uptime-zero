import * as Cause from "effect/Cause";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as RpcClientError from "effect/rpc/RpcClientError";
import { describe, expect, it } from "vite-plus/test";

import { MonitorNotFound } from "#/contracts/monitors.ts";
import { Unauthorized } from "#/contracts/rpc.ts";

import { shownValue } from "./rpc.ts";

const failed = (cause: Cause.Cause<unknown>, waiting = false) =>
  AsyncResult.failureWithPrevious(cause, {
    previous: Option.some(AsyncResult.success("page")),
    waiting,
  });
const unreachable = Cause.fail(
  new RpcClientError.RpcClientError({
    reason: new RpcClientError.RpcClientDefect({ message: "offline", cause: null }),
  }),
);

describe("shownValue", () => {
  it("keeps the last value when a refetch cannot reach the server, or the server breaks", () => {
    for (const result of [
      AsyncResult.success("page"),
      failed(unreachable),
      failed(unreachable, true),
      failed(Cause.die("a defect")),
    ]) {
      expect(shownValue(result)).toEqual(Option.some("page"));
    }
  });

  it("drops it when the API answers that it is gone or the session ran out", () => {
    expect(shownValue(failed(Cause.fail(new MonitorNotFound({ id: "a" }))))).toEqual(Option.none());
    expect(shownValue(failed(Cause.fail(new Unauthorized())))).toEqual(Option.none());
  });

  it("has nothing before the first answer", () => {
    expect(shownValue(AsyncResult.initial(true))).toEqual(Option.none());
    expect(shownValue(AsyncResult.failure(unreachable))).toEqual(Option.none());
  });
});

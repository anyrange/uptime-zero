import { expect, it } from "vite-plus/test";

import { publicTarget } from "./publicTarget.ts";

it("strips the query, fragment and credentials of a URL", () => {
  expect(publicTarget("http://a:b@host:8080/p/q?x=1#y")).toBe("http://host:8080/p/q");
  expect(publicTarget("not a url")).toBe("");
});

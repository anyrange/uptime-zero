import { describe, expect, it } from "vite-plus/test";

import { chunksForQuery } from "./chunks.ts";

describe("chunksForQuery", () => {
  it("keeps every chunk within D1's 100 parameters", () => {
    const ids = Array.from({ length: 120 }, (_, index) => index);
    expect(chunksForQuery(ids, 2).map((chunk) => chunk.length)).toEqual([50, 50, 20]);
    expect(chunksForQuery(ids, 1, 10).map((chunk) => chunk.length)).toEqual([90, 30]);
  });

  it("answers no chunk for no items", () => {
    expect(chunksForQuery([], 6)).toEqual([]);
  });
});

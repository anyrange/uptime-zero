import { describe, expect, it } from "vite-plus/test";

import { takeWithinBudget } from "./budget.ts";

describe("takeWithinBudget", () => {
  it("counts every retry a monitor may need", () => {
    const due = [{ retries: 3 }, { retries: 3 }, { retries: 0 }];
    expect(takeWithinBudget(due, 8)).toEqual([{ retries: 3 }, { retries: 3 }]);
    expect(takeWithinBudget(due, 9)).toEqual(due);
  });

  it("stops at the first monitor that does not fit, oldest first", () => {
    const due = [{ retries: 0 }, { retries: 3 }, { retries: 0 }];
    expect(takeWithinBudget(due, 3)).toEqual([{ retries: 0 }]);
  });

  it("takes nothing from nothing", () => {
    expect(takeWithinBudget([], 40)).toEqual([]);
  });
});

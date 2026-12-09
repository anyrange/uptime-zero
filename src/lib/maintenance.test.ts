import { describe, expect, it } from "vite-plus/test";

import {
  fromLocalInput,
  fromScheduleDraft,
  maintenancePhase,
  minutesToTime,
  newMaintenance,
  timeToMinutes,
  toLocalInput,
  toScheduleDraft,
} from "./maintenance.ts";

describe("maintenancePhase", () => {
  const next = { startsAt: 100, endsAt: 200 };

  it("is upcoming before the occurrence and active during it", () => {
    expect(maintenancePhase({ next }, 50)).toBe("upcoming");
    expect(maintenancePhase({ next }, 100)).toBe("active");
  });

  it("is ended without an occurrence", () => {
    expect(maintenancePhase({ next: null }, 50)).toBe("ended");
  });
});

describe("form values", () => {
  it("round-trips a local time to the minute", () => {
    const at = new Date(2026, 11, 9, 22, 30).getTime();
    expect(toLocalInput(at)).toBe("2026-12-09T22:30");
    expect(fromLocalInput(toLocalInput(at))).toBe(at);
    expect(fromLocalInput("")).toBeUndefined();
  });

  it("converts minutes after midnight", () => {
    expect(minutesToTime(3 * 60 + 5)).toBe("03:05");
    expect(timeToMinutes("03:05")).toBe(185);
    expect(timeToMinutes("")).toBeUndefined();
  });

  it("starts a new window on the next full hour", () => {
    const hour = 3_600_000;
    const { schedule } = newMaintenance(10 * hour + 1);
    expect(schedule).toEqual({ type: "once", startsAt: 11 * hour, endsAt: 12 * hour });
  });
});

describe("schedule drafts", () => {
  const now = new Date(2026, 11, 9, 10, 15).getTime();

  it("round-trips a weekly schedule, days in order", () => {
    const weekly = { type: "weekly", days: [3, 0], startMinute: 180, durationMinutes: 30 } as const;
    expect(fromScheduleDraft(toScheduleDraft(weekly, now))).toEqual({ ...weekly, days: [0, 3] });
  });

  it("round-trips a one-off schedule", () => {
    const once = { type: "once", startsAt: now, endsAt: now + 3_600_000 } as const;
    expect(fromScheduleDraft(toScheduleDraft(once, now))).toEqual(once);
  });

  it("is nothing while the draft is invalid", () => {
    const draft = toScheduleDraft({ type: "once", startsAt: now, endsAt: now + 60_000 }, now);
    expect(fromScheduleDraft({ ...draft, endsAt: draft.startsAt })).toBeUndefined();
    expect(fromScheduleDraft({ ...draft, type: "weekly", days: [] })).toBeUndefined();
  });
});

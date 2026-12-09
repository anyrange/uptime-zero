// The rules behind daily rollups (`Rollups.ts`): which days the daily cron rolls up, which raw
// checks it may then delete, and how readers join rolled-up days, raw checks and today's counts.
//
// Days are UTC, as epoch milliseconds of their midnight. The cron rolls up whole days that ended,
// in one contiguous run from the oldest unrolled check, so the latest rolled-up day ("rolled
// through") splits history: rollups up to it, raw checks after it until today (normally none),
// and today from the counts each check batch keeps on its monitor's row (`Scheduler.record`).

export const DAY = 86_400_000;

/**
 * How long daily totals are kept. Views read at most 30 days; at one row per monitor per day the
 * extra months cost little, and lowering check retention never empties a view.
 */
export const ROLLUP_DAYS = 90;

/** Days rolled up per cron run, so a first run over a long backlog stays bounded. */
export const MAX_ROLLUP_DAYS_PER_RUN = 31;

/** UTC midnight of the day `at` falls in. */
export const dayOf = (at: number) => Math.floor(at / DAY) * DAY;

/** The oldest day worth rolling up: older totals would be deleted straight away. */
export const rollupHorizon = (now: number) => dayOf(now) - (ROLLUP_DAYS - 1) * DAY;

/** Where to look for the oldest unrolled check: the day after the last rollup, within the horizon. */
export const unrolledFrom = (now: number, rolledThrough: number | null) =>
  Math.max(rollupHorizon(now), rolledThrough === null ? -Infinity : rolledThrough + DAY);

/**
 * The days this run rolls up, `[from, to)`: from the day of the oldest unrolled check, at most
 * {@link MAX_ROLLUP_DAYS_PER_RUN} days, never today. `undefined` when there is nothing to roll up.
 */
export const rollupWindow = (now: number, oldestUnrolled: number | null) => {
  const today = dayOf(now);
  if (oldestUnrolled === null || oldestUnrolled >= today) {
    return undefined;
  }
  const from = dayOf(oldestUnrolled);
  return { from, to: Math.min(today, from + MAX_ROLLUP_DAYS_PER_RUN * DAY) };
};

/**
 * Raw checks before this time may be deleted: those older than the retention setting, but only
 * once they are rolled up (`rolledUntil`), so pruning never loses a day of history.
 */
export const pruneBefore = (now: number, retentionDays: number, rolledUntil: number) =>
  Math.min(now - retentionDays * DAY, rolledUntil);

/** Where a reader asking for days since `since` switches from rollups to raw checks. */
export const rawFrom = (since: number, rolledThrough: number | null) =>
  rolledThrough === null ? since : Math.max(since, rolledThrough + DAY);

export interface DayTotals {
  readonly day: number;
  /** Checks that count for uptime: those made outside maintenance. */
  readonly total: number;
  /** Checks that passed, degraded ones included. */
  readonly up: number;
  readonly degraded: number;
  /** Checks made during maintenance, apart from `total`. */
  readonly maintenance: number;
}

/**
 * Share of passing checks over `days`, from `since` on; `null` when nothing was checked. Checks
 * made during maintenance are not in `total`, so they never count.
 */
export const uptime = (days: ReadonlyArray<DayTotals>, since = -Infinity) => {
  let total = 0;
  let up = 0;
  for (const day of days) {
    if (day.day >= since) {
      total += day.total;
      up += day.up;
    }
  }
  return total === 0 ? null : up / total;
};

/** A monitor's checks so far on `countedDay`, stored on its row. */
export interface DayCount {
  readonly countedDay: number;
  readonly dayTotal: number;
  readonly dayUp: number;
  readonly dayDegraded: number;
  readonly dayMaintenance: number;
}

/** Today's totals from a monitor's counts; `undefined` when it has no check today. */
export const countedToday = (count: DayCount, now: number): DayTotals | undefined =>
  count.countedDay === dayOf(now) && count.dayTotal + count.dayMaintenance > 0
    ? {
        day: count.countedDay,
        total: count.dayTotal,
        up: count.dayUp,
        degraded: count.dayDegraded,
        maintenance: count.dayMaintenance,
      }
    : undefined;

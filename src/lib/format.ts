// Numbers and times in the reader's locale, through Intl only: no words are written here.
import { getLocale } from "#/paraglide/runtime.js";

export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat(getLocale(), {
    style: "percent",
    maximumFractionDigits: ratio === 1 ? 0 : 2,
  }).format(ratio);
}

export function formatLatency(ms: number): string {
  return new Intl.NumberFormat(getLocale(), {
    style: "unit",
    unit: "millisecond",
    unitDisplay: "short",
    maximumFractionDigits: 0,
  }).format(ms);
}

export function formatDateTime(epochMs: number): string {
  return new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium", timeStyle: "short" }).format(
    epochMs,
  );
}

/** Two times as one range, the shared date written once: "Dec 9, 2026, 22:00 – 23:00". */
export function formatDateTimeRange(startMs: number, endMs: number): string {
  return new Intl.DateTimeFormat(getLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).formatRange(startMs, endMs);
}

/** A day of the week, 0 for Sunday, in the reader's language: "Sun". */
export function formatWeekday(day: number): string {
  // 2026-01-04 was a Sunday.
  return new Intl.DateTimeFormat(getLocale(), { weekday: "short", timeZone: "UTC" }).format(
    Date.UTC(2026, 0, 4 + day),
  );
}

/** Items joined as a list in the reader's language: "Sun, Wed and Sat". */
export function formatList(items: ReadonlyArray<string>): string {
  return new Intl.ListFormat(getLocale(), { style: "short", type: "conjunction" }).format(items);
}

export function formatDate(epochMs: number): string {
  return new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium", timeZone: "UTC" }).format(
    epochMs,
  );
}

const RELATIVE_UNITS = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
  ["second", 1000],
] as const;

/** "3 minutes ago", from `epochMs` to `now`. */
export function formatRelative(epochMs: number, now: number): string {
  const format = new Intl.RelativeTimeFormat(getLocale(), { numeric: "auto" });
  const elapsed = epochMs - now;
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(elapsed) >= size || unit === "second") {
      return format.format(Math.round(elapsed / size), unit);
    }
  }
  return format.format(0, "second");
}

/** A span of time in its two largest units, "2 hr, 5 min". */
export function formatDuration(ms: number): string {
  const parts = RELATIVE_UNITS.map(([unit, size]) => {
    const value = Math.floor(ms / size);
    ms -= value * size;
    return { unit, value };
  })
    .filter((part) => part.value > 0)
    .slice(0, 2)
    .map((part) =>
      new Intl.NumberFormat(getLocale(), {
        style: "unit",
        unit: part.unit,
        unitDisplay: "short",
      }).format(part.value),
    );
  if (parts.length === 0) {
    return new Intl.NumberFormat(getLocale(), {
      style: "unit",
      unit: "second",
      unitDisplay: "short",
    }).format(0);
  }
  return new Intl.ListFormat(getLocale(), { style: "narrow", type: "unit" }).format(parts);
}

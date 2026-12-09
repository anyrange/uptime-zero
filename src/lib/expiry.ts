// Where a domain's or certificate's expiry stands, for the monitor page: not read yet, couldn't be
// read, or a date and the days left. A failed read shows its reason, never the last known date.
import type { ExpiryCheck } from "#/contracts/monitors.ts";

const DAY = 86_400_000;
/** The first alert threshold (`ALERT_DAYS` on the server): from here it shows as a warning. */
export const EXPIRY_SOON_DAYS = 30;

export type ExpiryStanding =
  | { readonly state: "unchecked" }
  | { readonly state: "failed"; readonly reason: string }
  | {
      readonly state: "read";
      readonly expiresAt: number;
      /** Whole days left; negative once expired. */
      readonly daysLeft: number;
      readonly tone: "ok" | "soon" | "expired";
    };

export function expiryStanding(check: ExpiryCheck, now: number): ExpiryStanding {
  if (check.error !== null) {
    return { state: "failed", reason: check.error };
  }
  if (check.checkedAt === null || check.expiresAt === null) {
    return { state: "unchecked" };
  }
  const daysLeft = Math.floor((check.expiresAt - now) / DAY);
  return {
    state: "read",
    expiresAt: check.expiresAt,
    daysLeft,
    tone: daysLeft < 0 ? "expired" : daysLeft <= EXPIRY_SOON_DAYS ? "soon" : "ok",
  };
}

// What a monitor's expiry check reads, and when it alerts. Pure, so tested without D1.
import type { ExpiryKind, ProbeConfig } from "#/contracts/monitors.ts";

import { registrableDomain } from "./domain.ts";

const DAY = 86_400_000;

/** Days before expiry at which an alert goes out, once each per expiry date. */
export const ALERT_DAYS = [30, 14, 3] as const;

export interface ExpiryTarget {
  readonly kind: ExpiryKind;
  /** The registered domain, or the certificate's `host:port`. */
  readonly target: string;
}

const domainOf = (host: string): Array<ExpiryTarget> => {
  const domain = registrableDomain(host);
  return domain === null ? [] : [{ kind: "domain", target: domain }];
};

/**
 * The domain and certificate a monitor watches: an HTTP monitor its URL's domain and, for https,
 * the certificate on its host and port; a TCP monitor its host's domain. None for an IP address,
 * or when the monitor does not watch expiry.
 */
export function expiryTargets(config: ProbeConfig): ReadonlyArray<ExpiryTarget> {
  if (!config.checkExpiry) {
    return [];
  }
  if (config.type === "tcp") {
    return domainOf(config.host);
  }
  // `hostname` keeps an IPv6 address's brackets, which `registrableDomain` turns away.
  const url = new URL(config.url);
  const targets = domainOf(url.hostname);
  if (url.protocol === "https:") {
    targets.push({ kind: "certificate", target: `${url.hostname}:${url.port || "443"}` });
  }
  return targets;
}

/** A certificate target back into where to connect. */
export function certificateAddress(target: string) {
  const colon = target.lastIndexOf(":");
  return {
    // An IPv6 address is kept bracketed in the target, as in a URL; the socket takes it bare.
    hostname: target.slice(0, colon).replace(/^\[(.*)\]$/, "$1"),
    port: Number(target.slice(colon + 1)),
  };
}

/** Whole days from `now` until `expiresAt`; negative once it has passed. */
const daysLeft = (expiresAt: number, now: number) => Math.floor((expiresAt - now) / DAY);

export interface ExpiryAlert {
  /** The threshold, in days, to alert for now. */
  readonly alert: number | null;
  /** What the row stores as alerted. */
  readonly alertedDays: number | null;
}

/**
 * The alert a reading calls for. `previous` is what the row held: its date and the smallest
 * threshold already alerted for it. A new date (a renewal) starts the thresholds over. Answers the
 * threshold to alert for now, if any, and what to store.
 */
export function expiryAlert(
  previous: { readonly expiresAt: number | null; readonly alertedDays: number | null },
  expiresAt: number,
  now: number,
): ExpiryAlert {
  const alerted = previous.expiresAt === expiresAt ? previous.alertedDays : null;
  const left = daysLeft(expiresAt, now);
  // The smallest threshold reached: one alert, however many were skipped since the last read.
  const reached = ALERT_DAYS.filter((days) => left <= days).at(-1);
  if (reached === undefined || (alerted !== null && reached >= alerted)) {
    return { alert: null, alertedDays: alerted };
  }
  return { alert: reached, alertedDays: reached };
}

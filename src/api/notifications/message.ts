// What an alert says, shared by every provider in `providers/`: pure, so the requests are tested
// without the network. The words are English: they leave the app for chat tools that have no
// locale to match.
import type { ExpiryKind } from "#/contracts/monitors.ts";

/** `url` is where an HTTP monitor points, without its secrets (`publicTarget`); others have none. */
interface AlertMonitor {
  readonly id: string;
  readonly name: string;
  readonly url: string | null;
}

export type AlertEvent =
  | {
      readonly kind: "status";
      readonly monitor: AlertMonitor;
      readonly status: "up" | "down";
      readonly at: number;
      /** Why the monitor went down; null for a recovery. */
      readonly cause: string | null;
    }
  | {
      /** A domain or certificate the monitor watches nears its expiry date, or has passed it. */
      readonly kind: "expiring";
      readonly monitor: AlertMonitor;
      readonly expiry: {
        readonly kind: ExpiryKind;
        /** The registered domain, or the certificate's `host:port`. */
        readonly target: string;
        readonly expiresAt: number;
      };
      readonly at: number;
    }
  | { readonly kind: "test"; readonly channelName: string; readonly at: number };

/** Where an alert stands: picks each provider's colour, icon and priority. */
type Tone = "down" | "up" | "expiring" | "test";

export const tone = (event: AlertEvent): Tone =>
  event.kind === "status" ? event.status : event.kind;

/** The status colours of DESIGN.md (red-500, green-500, amber-500, neutral-500). */
export const COLOR = {
  down: 0xef_44_44,
  up: 0x22_c5_5e,
  expiring: 0xf5_9e_0b,
  test: 0x73_73_73,
} as const;
export const ICON = { down: "🔴", up: "✅", expiring: "⚠️", test: "🔔" } as const;

const DAY = 86_400_000;
const EXPIRY_NOUN = { domain: "Domain", certificate: "Certificate for" } as const;

/** "expires in 13 days", from when the alert was raised. */
const expiresIn = (expiresAt: number, at: number) => {
  const days = Math.floor((expiresAt - at) / DAY);
  if (days < 0) {
    return "has expired";
  }
  return days === 0 ? "expires today" : `expires in ${days} day${days === 1 ? "" : "s"}`;
};

/** The monitor's link: an HTTP monitor's URL, opened from push notifications. */
export const monitorUrl = (event: AlertEvent) =>
  event.kind === "test" ? undefined : (event.monitor.url ?? undefined);

/** A server URL with its path kept but without a trailing slash, so a path can be appended. */
export const trimSlash = (url: string) => url.replace(/\/+$/, "");

export const title = (event: AlertEvent) => {
  if (event.kind === "test") {
    return `Test alert for ${event.channelName}`;
  }
  if (event.kind === "expiring") {
    const { kind, target, expiresAt } = event.expiry;
    return `${EXPIRY_NOUN[kind]} ${target} ${expiresIn(expiresAt, event.at)}`;
  }
  return event.status === "down"
    ? `${event.monitor.name} is down`
    : `${event.monitor.name} is back up`;
};

/** Never empty: Slack, Pushover and Gotify refuse a message without a body. */
export const detailLines = (event: AlertEvent): ReadonlyArray<string> => {
  if (event.kind === "test") {
    return ["Uptime Zero can reach this channel."];
  }
  if (event.kind === "expiring") {
    const date = new Date(event.expiry.expiresAt).toISOString().slice(0, 10);
    return [`Expiry date: ${date}`, `Watched by ${event.monitor.name}`];
  }
  const url = event.monitor.url === null ? [] : [event.monitor.url];
  return [
    event.status === "down" ? (event.cause ?? "Check failed") : "Checks are passing again",
    ...url,
  ];
};

export const details = (event: AlertEvent) => detailLines(event).join("\n");

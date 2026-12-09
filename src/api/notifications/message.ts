// What an alert says, shared by every provider in `providers/`: pure, so the payloads are tested
// without the network. The words are English: they leave the app for chat tools that have no
// locale to match.
export type AlertEvent =
  | {
      readonly kind: "status";
      readonly monitor: { readonly id: string; readonly name: string; readonly url: string };
      readonly status: "up" | "down";
      readonly at: number;
      /** Why the monitor went down; null for a recovery. */
      readonly cause: string | null;
    }
  | { readonly kind: "test"; readonly channelName: string; readonly at: number };

/** One JSON POST to a provider. */
export interface OutgoingRequest {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

/** Where an alert stands: picks each provider's colour, icon and priority. */
type Tone = "down" | "up" | "test";

export const tone = (event: AlertEvent): Tone => (event.kind === "test" ? "test" : event.status);

/** The status colours of DESIGN.md (red-500, green-500, neutral-500). */
export const COLOR = { down: 0xef_44_44, up: 0x22_c5_5e, test: 0x73_73_73 } as const;
export const ICON = { down: "🔴", up: "✅", test: "🔔" } as const;

/** A server URL with its path kept but without a trailing slash, so a path can be appended. */
export const trimSlash = (url: string) => url.replace(/\/+$/, "");

export const title = (event: AlertEvent) => {
  if (event.kind === "test") {
    return `Test alert for ${event.channelName}`;
  }
  return event.status === "down"
    ? `${event.monitor.name} is down`
    : `${event.monitor.name} is back up`;
};

export const detailLines = (event: AlertEvent): ReadonlyArray<string> => {
  if (event.kind === "test") {
    return ["Uptime Zero can reach this channel."];
  }
  return event.status === "down"
    ? [event.cause ?? "Check failed", event.monitor.url]
    : [event.monitor.url];
};

export const details = (event: AlertEvent) => detailLines(event).join("\n");

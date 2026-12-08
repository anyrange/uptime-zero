// What each provider receives for an alert: pure, so the payloads are tested without the network.
// The words are English: they leave the app for chat tools that have no locale to match.
import type { ChannelConfig } from "#/contracts/notifications.ts";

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

export interface OutgoingRequest {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

const RED = 0xef_44_44;
const GREEN = 0x22_c5_5e;
const GREY = 0x73_73_73;

const title = (event: AlertEvent) => {
  if (event.kind === "test") {
    return `Test alert for ${event.channelName}`;
  }
  return event.status === "down"
    ? `${event.monitor.name} is down`
    : `${event.monitor.name} is back up`;
};

const details = (event: AlertEvent) => {
  if (event.kind === "test") {
    return "Uptime Zero can reach this channel.";
  }
  return event.status === "down"
    ? `${event.cause ?? "Check failed"}\n${event.monitor.url}`
    : event.monitor.url;
};

/** The JSON a plain webhook receives: stable field names for whoever parses it. */
const webhookBody = (event: AlertEvent) =>
  event.kind === "test"
    ? { event: "test", channel: event.channelName, at: new Date(event.at).toISOString() }
    : {
        event: event.status === "down" ? "monitor.down" : "monitor.up",
        monitor: event.monitor,
        status: event.status,
        cause: event.cause,
        at: new Date(event.at).toISOString(),
      };

export function buildRequest(config: ChannelConfig, event: AlertEvent): OutgoingRequest {
  switch (config.provider) {
    case "discord": {
      const color = event.kind === "test" ? GREY : event.status === "down" ? RED : GREEN;
      return {
        url: config.webhookUrl,
        headers: {},
        body: {
          embeds: [
            {
              title: title(event),
              description: details(event),
              color,
              timestamp: new Date(event.at).toISOString(),
            },
          ],
        },
      };
    }
    case "telegram": {
      const icon = event.kind === "test" ? "🔔" : event.status === "down" ? "🔴" : "✅";
      return {
        url: `https://api.telegram.org/bot${config.botToken}/sendMessage`,
        headers: {},
        body: {
          chat_id: config.chatId,
          text: `${icon} ${title(event)}\n${details(event)}`,
          link_preview_options: { is_disabled: true },
        },
      };
    }
    case "webhook":
      return {
        url: config.url,
        headers: Object.fromEntries(config.headers.map((header) => [header.name, header.value])),
        body: webhookBody(event),
      };
  }
}

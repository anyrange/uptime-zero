// What each provider receives for an alert: pure, so the payloads are tested without the network.
// The words are English: they leave the app for chat tools that have no locale to match.
import type { ExpiryKind } from "#/contracts/monitors.ts";
import type { ChannelConfig } from "#/contracts/notifications.ts";

/** `url` is what an HTTP monitor requests; other types have none. */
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

export interface OutgoingRequest {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

/** Where an alert stands: picks each provider's colour, icon and priority. */
type Tone = "down" | "up" | "expiring" | "test";

const tone = (event: AlertEvent): Tone => (event.kind === "status" ? event.status : event.kind);

/** The status colours of DESIGN.md (red-500, green-500, amber-500, neutral-500). */
const COLOR = { down: 0xef_44_44, up: 0x22_c5_5e, expiring: 0xf5_9e_0b, test: 0x73_73_73 } as const;
const ICON = { down: "🔴", up: "✅", expiring: "⚠️", test: "🔔" } as const;

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

const DEFAULT_NTFY_SERVER = "https://ntfy.sh";
/** ntfy priorities run 1–5; 4 is "high" (a long vibration and a pop-over), 5 is for pagers. */
const NTFY_PRIORITY = { down: 4, up: 3, expiring: 3, test: 3 } as const;
const NTFY_TAGS = {
  down: ["rotating_light"],
  up: ["white_check_mark"],
  expiring: ["warning"],
  test: ["bell"],
} as const;
/** Pushover priorities run −2–2; 1 bypasses quiet hours. 2 needs acknowledgement, so is not used. */
const PUSHOVER_PRIORITY = { down: 1, up: 0, expiring: 0, test: 0 } as const;
/** Gotify priorities run 0–10; clients notify with sound from 4 and loudly from 8. */
const GOTIFY_PRIORITY = { down: 8, up: 5, expiring: 5, test: 5 } as const;
/** Teams' Adaptive Card text colours. */
const TEAMS_COLOR = {
  down: "Attention",
  up: "Good",
  expiring: "Warning",
  test: "Default",
} as const;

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
const monitorUrl = (event: AlertEvent) =>
  event.kind === "test" ? undefined : (event.monitor.url ?? undefined);

/** A server URL with its path kept but without a trailing slash, so a path can be appended. */
const trimSlash = (url: string) => url.replace(/\/+$/, "");

/** Slack's mrkdwn treats these three as control characters. */
const slackEscape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const title = (event: AlertEvent) => {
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

const detailLines = (event: AlertEvent): ReadonlyArray<string> => {
  if (event.kind === "test") {
    return ["Uptime Zero can reach this channel."];
  }
  if (event.kind === "expiring") {
    const date = new Date(event.expiry.expiresAt).toISOString().slice(0, 10);
    return [`Expiry date: ${date}`, `Watched by ${event.monitor.name}`];
  }
  const url = event.monitor.url === null ? [] : [event.monitor.url];
  return event.status === "down" ? [event.cause ?? "Check failed", ...url] : url;
};

const details = (event: AlertEvent) => detailLines(event).join("\n");

/** The JSON a plain webhook receives: stable field names for whoever parses it. */
const webhookBody = (event: AlertEvent) => {
  const at = new Date(event.at).toISOString();
  switch (event.kind) {
    case "test":
      return { event: "test", channel: event.channelName, at };
    case "expiring":
      return {
        event: "monitor.expiring",
        monitor: event.monitor,
        expiry: {
          kind: event.expiry.kind,
          target: event.expiry.target,
          expiresAt: new Date(event.expiry.expiresAt).toISOString(),
        },
        at,
      };
    case "status":
      return {
        event: event.status === "down" ? "monitor.down" : "monitor.up",
        monitor: event.monitor,
        status: event.status,
        cause: event.cause,
        at,
      };
  }
};

export function buildRequest(config: ChannelConfig, event: AlertEvent): OutgoingRequest {
  const at = new Date(event.at).toISOString();
  switch (config.provider) {
    case "discord":
      return {
        url: config.webhookUrl,
        headers: {},
        body: {
          embeds: [
            {
              title: title(event),
              description: details(event),
              color: COLOR[tone(event)],
              timestamp: at,
            },
          ],
        },
      };
    case "slack":
      // `text` is what the notification shows; the attachment carries the status colour bar.
      return {
        url: config.webhookUrl,
        headers: {},
        body: {
          text: slackEscape(`${ICON[tone(event)]} ${title(event)}`),
          attachments: [
            {
              color: hex(COLOR[tone(event)]),
              blocks: [
                {
                  type: "section",
                  text: { type: "mrkdwn", text: slackEscape(details(event)) },
                },
                {
                  type: "context",
                  elements: [
                    {
                      type: "mrkdwn",
                      text: `<!date^${Math.floor(event.at / 1000)}^{date_short_pretty} {time}|${at}>`,
                    },
                  ],
                },
              ],
            },
          ],
        },
      };
    case "teams":
      // A Workflows webhook ("Send webhook alerts to a channel") takes a message whose attachment
      // is an Adaptive Card; it answers 202. No webhook maximum is documented, so stay on 1.4.
      return {
        url: config.webhookUrl,
        headers: {},
        body: {
          type: "message",
          attachments: [
            {
              contentType: "application/vnd.microsoft.card.adaptive",
              contentUrl: null,
              content: {
                $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
                type: "AdaptiveCard",
                version: "1.4",
                body: [
                  {
                    type: "TextBlock",
                    text: title(event),
                    weight: "Bolder",
                    size: "Medium",
                    color: TEAMS_COLOR[tone(event)],
                    wrap: true,
                  },
                  ...detailLines(event).map((line) => ({
                    type: "TextBlock",
                    text: line,
                    isSubtle: true,
                    spacing: "Small",
                    wrap: true,
                  })),
                ],
              },
            },
          ],
        },
      };
    case "google-chat":
      return {
        url: config.webhookUrl,
        headers: {},
        body: { text: `${ICON[tone(event)]} *${title(event)}*\n${details(event)}` },
      };
    case "telegram":
      return {
        url: `https://api.telegram.org/bot${config.botToken}/sendMessage`,
        headers: {},
        body: {
          chat_id: config.chatId,
          text: `${ICON[tone(event)]} ${title(event)}\n${details(event)}`,
          link_preview_options: { is_disabled: true },
        },
      };
    case "ntfy":
      // JSON publishing goes to the server root and names the topic in the body.
      return {
        url: `${trimSlash(config.serverUrl ?? DEFAULT_NTFY_SERVER)}/`,
        headers: config.token === undefined ? {} : { authorization: `Bearer ${config.token}` },
        body: {
          topic: config.topic,
          title: title(event),
          message: details(event),
          priority: NTFY_PRIORITY[tone(event)],
          tags: NTFY_TAGS[tone(event)],
          // Tapping the notification opens the monitored URL; JSON drops it when there is none.
          click: monitorUrl(event),
        },
      };
    case "pushover":
      return {
        url: "https://api.pushover.net/1/messages.json",
        headers: {},
        body: {
          token: config.appToken,
          user: config.userKey,
          title: title(event),
          message: details(event),
          priority: PUSHOVER_PRIORITY[tone(event)],
          timestamp: Math.floor(event.at / 1000),
          url: monitorUrl(event),
        },
      };
    case "gotify":
      return {
        url: `${trimSlash(config.serverUrl)}/message`,
        headers: { "x-gotify-key": config.appToken },
        body: {
          title: title(event),
          message: details(event),
          priority: GOTIFY_PRIORITY[tone(event)],
        },
      };
    case "resend":
      return {
        url: "https://api.resend.com/emails",
        headers: { authorization: `Bearer ${config.apiKey}` },
        body: {
          from: config.from,
          to: [config.to],
          subject: title(event),
          text: `${details(event)}\n\n${at}`,
        },
      };
    case "webhook":
      return {
        url: config.url,
        headers: Object.fromEntries(config.headers.map((header) => [header.name, header.value])),
        body: webhookBody(event),
      };
  }
}

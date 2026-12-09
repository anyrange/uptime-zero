import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { SlackConfig } from "#/contracts/channels/slack.ts";

import { COLOR, ICON, details, title, tone } from "../message.ts";
import type { AlertEvent } from "../message.ts";

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

/** Slack's mrkdwn treats these three as control characters. */
const slackEscape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// `text` is what the notification shows; the attachment carries the status colour bar.
export const buildRequest = (config: SlackConfig, event: AlertEvent) =>
  HttpClientRequest.post(config.webhookUrl).pipe(
    HttpClientRequest.bodyJsonUnsafe({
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
                  text: `<!date^${Math.floor(event.at / 1000)}^{date_short_pretty} {time}|${new Date(event.at).toISOString()}>`,
                },
              ],
            },
          ],
        },
      ],
    }),
  );

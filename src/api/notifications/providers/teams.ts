import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { TeamsConfig } from "#/contracts/channels/teams.ts";

import { detailLines, title, tone } from "../message.ts";
import type { AlertEvent } from "../message.ts";

/** Adaptive Card text colours. */
const COLOR = { down: "Attention", up: "Good", expiring: "Warning", test: "Default" } as const;

// A Workflows webhook ("Send webhook alerts to a channel") takes a message whose attachment is an
// Adaptive Card; it answers 202. No webhook maximum is documented, so stay on 1.4.
export const buildRequest = (config: TeamsConfig, event: AlertEvent) =>
  HttpClientRequest.post(config.webhookUrl).pipe(
    HttpClientRequest.bodyJsonUnsafe({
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
                color: COLOR[tone(event)],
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
    }),
  );

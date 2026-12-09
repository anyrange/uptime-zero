import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { ResendConfig } from "#/contracts/channels/resend.ts";

import { details, title } from "../message.ts";
import type { AlertEvent } from "../message.ts";

export const buildRequest = (config: ResendConfig, event: AlertEvent) =>
  HttpClientRequest.post("https://api.resend.com/emails").pipe(
    HttpClientRequest.bearerToken(config.apiKey),
    HttpClientRequest.bodyJsonUnsafe({
      from: config.from,
      to: [config.to],
      subject: title(event),
      text: `${details(event)}\n\n${new Date(event.at).toISOString()}`,
    }),
  );

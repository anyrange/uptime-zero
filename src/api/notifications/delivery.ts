// Why a send failed, and whether trying again can help. The reasons name the provider's answer, never
// the request: webhook URLs and headers carry credentials, and the reason reaches logs and the
// admin's screen.
import * as Schema from "effect/Schema";

/** The provider refused the alert for good (a revoked webhook, a wrong token): retrying cannot help. */
export class DeliveryRejected extends Schema.TaggedError<DeliveryRejected>()("DeliveryRejected", {
  reason: Schema.String,
}) {}

/** The provider was unreachable, slow or overloaded: a later attempt may get through. */
export class DeliveryUnavailable extends Schema.TaggedError<DeliveryUnavailable>()(
  "DeliveryUnavailable",
  { reason: Schema.String },
) {}

/** A 4xx means the request itself is wrong, except 408 (the provider gave up waiting) and 429. */
export const isPermanent = (status: number) =>
  status >= 400 && status < 500 && status !== 408 && status !== 429;

/** The failure for an answer outside 2xx. Providers explain a refusal in the body (a wrong chat id). */
export const refusal = (status: number, body: string) => {
  const reason = `HTTP ${status} ${body.slice(0, 200)}`.trim();
  return isPermanent(status)
    ? new DeliveryRejected({ reason })
    : new DeliveryUnavailable({ reason });
};

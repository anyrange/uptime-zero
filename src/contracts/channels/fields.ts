// The field shapes provider configs share.
import * as Schema from "effect/Schema";

import { isHttpUrl } from "../monitors.ts";

/** A provider endpoint. */
export const ChannelUrl = Schema.Trimmed.check(isHttpUrl, Schema.isMaxLength(2048));
/** A token or id the provider issued. */
export const ChannelText = Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(512));

/** One mailbox; the plain form keeps a typo from silently swallowing alerts. */
export const ChannelEmail = Schema.Trimmed.check(
  Schema.isPattern(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/),
  Schema.isMaxLength(254),
);

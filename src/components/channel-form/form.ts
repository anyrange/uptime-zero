// The channel form's hook, so each provider's fields can live in their own module (`withForm`),
// and the field checks those modules share.
import { createFormHook, createFormHookContexts, formOptions } from "@tanstack/react-form";
import * as Schema from "effect/Schema";

import { ChannelEmail, ChannelText, ChannelUrl } from "#/contracts/channels/fields.ts";
import { toChannelDraft } from "#/lib/channels.ts";

const { fieldContext, formContext } = createFormHookContexts();

export const { useAppForm: useChannelForm, withForm: withChannelForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {},
  formComponents: {},
});

/** Types a provider module's `form` as the channel form's. */
export const channelFormOptions = formOptions({ defaultValues: toChannelDraft() });

export const urlSchema = Schema.toStandardSchemaV1(ChannelUrl);
export const textSchema = Schema.toStandardSchemaV1(ChannelText);
export const emailSchema = Schema.toStandardSchemaV1(ChannelEmail);
/** Fields that may stay blank. */
export const optionalUrlSchema = Schema.toStandardSchemaV1(
  Schema.Union([Schema.Literal(""), ChannelUrl]),
);
export const optionalTextSchema = Schema.toStandardSchemaV1(
  Schema.Union([Schema.Literal(""), ChannelText]),
);

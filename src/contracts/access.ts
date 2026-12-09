// Ways in besides the password: Cloudflare Access sign-in for the admin, and read-only API tokens
// for tools (the JSON API at /api/v1/ and the MCP endpoint at /mcp).
import * as Schema from "effect/Schema";

/** A Zero Trust team's domain, as Cloudflare shows it: `<team>.cloudflareaccess.com`. */
export const AccessTeamDomain = Schema.Trimmed.check(
  Schema.isPattern(/^[a-z0-9-]+\.cloudflareaccess\.com$/),
);

/** An Access application's audience (AUD) tag. */
export const AccessAudience = Schema.Trimmed.check(Schema.isPattern(/^[A-Za-z0-9]{32,128}$/));

/**
 * Which Access application may sign the admin in. Neither value is a secret: the application's
 * tokens are signed by the team's key, which this only names.
 */
export const CloudflareAccess = Schema.Struct({
  teamDomain: AccessTeamDomain,
  aud: AccessAudience,
});
export type CloudflareAccess = typeof CloudflareAccess.Type;

/** What the sign-in page offers besides the password. */
export const SignInOptions = Schema.Struct({ cloudflareAccess: Schema.Boolean });
export type SignInOptions = typeof SignInOptions.Type;

export const ApiTokenName = Schema.Trimmed.check(Schema.isNonEmpty(), Schema.isMaxLength(100));

/** A read-only API token as the admin sees it later: never the token itself. */
export const ApiToken = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** The token's first characters, to tell tokens apart. */
  prefix: Schema.String,
  createdAt: Schema.Number,
  /** To the nearest few minutes; `null` until first used. */
  lastUsedAt: Schema.NullOr(Schema.Number),
});
export type ApiToken = typeof ApiToken.Type;

/** A new token and, this once, its secret. Only a hash of it is stored. */
export const CreatedApiToken = Schema.Struct({ token: ApiToken, secret: Schema.String });
export type CreatedApiToken = typeof CreatedApiToken.Type;

export class ApiTokenNotFound extends Schema.TaggedError<ApiTokenNotFound>()("ApiTokenNotFound", {
  id: Schema.String,
}) {}

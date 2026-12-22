/**
 * A monitored URL without what may be secret in it (credentials, query, fragment): how it leaves the
 * app, in alerts and in the read-only API.
 */
export function publicTarget(url: string): string {
  if (!URL.canParse(url)) {
    return "";
  }
  const parsed = new URL(url);
  return `${parsed.origin}${parsed.pathname}`;
}

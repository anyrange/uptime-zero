/**
 * Whether a request carrying the Cloudflare Access cookie came from the app's own pages. The
 * session cookie is `SameSite=Strict`, but the Access cookie may be sent cross-site, so another
 * site could otherwise make the admin's browser call a procedure.
 *
 * Browsers send `Sec-Fetch-Site`; without it (an older browser, or a client that is not one) an
 * `Origin`, if any, must name this host.
 */
export const isSameOrigin = (headers: Readonly<Record<string, string | undefined>>) => {
  const site = headers["sec-fetch-site"];
  if (site !== undefined) {
    return site === "same-origin";
  }
  const origin = headers["origin"];
  if (origin === undefined) {
    return true;
  }
  // `null` and other opaque origins do not parse.
  return URL.canParse(origin) && new URL(origin).host === headers["host"];
};

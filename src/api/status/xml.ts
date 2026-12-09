// Text placed in XML (the feed, the badge). Admin-written titles and messages go through it, so
// they can never close an element or open a new one.

/** Control characters XML 1.0 does not allow, even escaped: a feed holding one fails to parse. */
// oxlint-disable-next-line no-control-regex -- matching control characters is the point.
const INVALID = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

const ENTITIES = new Map([
  ["&", "&amp;"],
  ["<", "&lt;"],
  [">", "&gt;"],
  ['"', "&quot;"],
  ["'", "&apos;"],
]);

/** `text` as XML character data or an attribute value. */
export const escapeXml = (text: string) =>
  text.replaceAll(INVALID, "").replaceAll(/[&<>"']/g, (char) => ENTITIES.get(char) ?? char);

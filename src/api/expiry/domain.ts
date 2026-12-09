// The registered domain behind a host name, for its RDAP lookup: `api.acme.dev` → `acme.dev`. Best
// effort without the Public Suffix List: the last two labels, or the last three under a suffix
// people commonly register below (`acme.co.uk`). A host under a suffix missing from the list is
// looked up one label too short, which RDAP answers as not found, so it shows as couldn't read
// rather than as a wrong date.

/** Second-level suffixes under which a name is registered at the third level. */
const MULTI_LABEL_SUFFIXES = new Set([
  "co.uk",
  "org.uk",
  "me.uk",
  "ltd.uk",
  "plc.uk",
  "ac.uk",
  "gov.uk",
  "com.au",
  "net.au",
  "org.au",
  "co.nz",
  "org.nz",
  "co.jp",
  "ne.jp",
  "or.jp",
  "co.kr",
  "co.in",
  "co.za",
  "co.il",
  "com.br",
  "com.cn",
  "com.mx",
  "com.ar",
  "com.tr",
  "com.sg",
  "com.hk",
  "com.tw",
]);

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** The domain to look up for `host`, or `null` for an IP address or a single-label name. */
export function registrableDomain(host: string): string | null {
  const name = host.toLowerCase().replace(/\.$/, "");
  if (name.includes(":") || IPV4.test(name)) {
    return null;
  }
  const labels = name.split(".");
  if (labels.length < 2 || labels.some((label) => label === "")) {
    return null;
  }
  const take = MULTI_LABEL_SUFFIXES.has(labels.slice(-2).join(".")) ? 3 : 2;
  return labels.length < take ? null : labels.slice(-take).join(".");
}

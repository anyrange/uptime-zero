// Reading a domain's registration expiry over RDAP: IANA's bootstrap file names each TLD's RDAP
// server, and the server's domain answer carries an `expiration` event. Pure, so both are tested
// without the network.
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

/** IANA's registry of RDAP servers by TLD (RFC 9224). */
export const BOOTSTRAP_URL = "https://data.iana.org/rdap/dns.json";

/** `services` pairs a list of TLDs with the base URLs of their RDAP servers. */
const Bootstrap = Schema.Struct({
  services: Schema.Array(Schema.Tuple([Schema.Array(Schema.String), Schema.Array(Schema.String)])),
});

/** TLD → RDAP base URL, ending in `/`. */
export type RdapServers = ReadonlyMap<string, string>;

/** The bootstrap file as a lookup table, preferring each TLD's https server. */
export function parseBootstrap(json: unknown): RdapServers | undefined {
  const decoded = Schema.decodeUnknownExit(Bootstrap)(json);
  if (Exit.isFailure(decoded)) {
    return undefined;
  }
  const servers = new Map<string, string>();
  for (const [tlds, urls] of decoded.value.services) {
    const url = urls.find((candidate) => candidate.startsWith("https://")) ?? urls[0];
    if (url === undefined) {
      continue;
    }
    for (const tld of tlds) {
      servers.set(tld.toLowerCase(), url.endsWith("/") ? url : `${url}/`);
    }
  }
  return servers;
}

/** Where to ask about `domain`, or `null` when its TLD has no RDAP server. */
export function rdapUrl(servers: RdapServers, domain: string): string | null {
  const tld = domain.slice(domain.lastIndexOf(".") + 1);
  const base = servers.get(tld);
  return base === undefined ? null : `${base}domain/${domain}`;
}

const DomainAnswer = Schema.Struct({
  events: Schema.optional(
    Schema.Array(Schema.Struct({ eventAction: Schema.String, eventDate: Schema.String })),
  ),
  entities: Schema.optional(
    Schema.Array(
      Schema.Struct({
        roles: Schema.optional(Schema.Array(Schema.String)),
        vcardArray: Schema.optional(Schema.Unknown),
      }),
    ),
  ),
});

export type RdapExpiry =
  | { readonly ok: true; readonly expiresAt: number; readonly registrar: string | null }
  | { readonly ok: false; readonly reason: string };

/** A jCard's formatted name: `["vcard", [["fn", {}, "text", "Name"], …]]`. */
const vcardName = (vcard: unknown): string | null => {
  if (!Array.isArray(vcard) || !Array.isArray(vcard[1])) {
    return null;
  }
  for (const property of vcard[1]) {
    if (Array.isArray(property) && property[0] === "fn" && typeof property[3] === "string") {
      return property[3].trim() === "" ? null : property[3].trim();
    }
  }
  return null;
};

/** The expiration date and registrar from a domain answer. */
export function parseRdapDomain(json: unknown): RdapExpiry {
  const decoded = Schema.decodeUnknownExit(DomainAnswer)(json);
  if (Exit.isFailure(decoded)) {
    return { ok: false, reason: "Unexpected RDAP answer" };
  }
  const { events = [], entities = [] } = decoded.value;
  const expiration = events.find((event) => event.eventAction === "expiration");
  if (expiration === undefined) {
    return { ok: false, reason: "The registry publishes no expiry date" };
  }
  const expiresAt = Date.parse(expiration.eventDate);
  if (Number.isNaN(expiresAt)) {
    return { ok: false, reason: "Unexpected RDAP answer" };
  }
  const registrar = entities.find((entity) => entity.roles?.includes("registrar"));
  return {
    ok: true,
    expiresAt,
    registrar: registrar === undefined ? null : vcardName(registrar.vcardArray),
  };
}

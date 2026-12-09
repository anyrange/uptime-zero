import { describe, expect, it } from "vite-plus/test";

import { parseBootstrap, parseRdapDomain, rdapUrl } from "./rdap.ts";

// Shapes from IANA's dns.json and Verisign's and Google's answers, trimmed.
const bootstrap = {
  version: "1.0",
  publication: "2026-12-02T20:00:03Z",
  services: [
    [["com", "net"], ["https://rdap.verisign.com/com/v1/"]],
    [
      ["dev", "app"],
      ["http://pubapi.registry.google/rdap", "https://pubapi.registry.google/rdap"],
    ],
    [["uk"], ["https://rdap.nominet.uk/uk/"]],
  ],
};

describe("RDAP bootstrap", () => {
  const servers = parseBootstrap(bootstrap);

  it("finds the TLD's server, preferring https and adding the slash", () => {
    expect(servers).toBeDefined();
    if (servers === undefined) {
      return;
    }
    expect(rdapUrl(servers, "example.com")).toBe(
      "https://rdap.verisign.com/com/v1/domain/example.com",
    );
    expect(rdapUrl(servers, "web.dev")).toBe("https://pubapi.registry.google/rdap/domain/web.dev");
    expect(rdapUrl(servers, "acme.co.uk")).toBe("https://rdap.nominet.uk/uk/domain/acme.co.uk");
  });

  it("has no server for a TLD without RDAP", () => {
    expect(servers === undefined ? "missing" : rdapUrl(servers, "acme.io")).toBeNull();
  });

  it("rejects a file of another shape", () => {
    expect(parseBootstrap({ services: "none" })).toBeUndefined();
  });
});

describe("parseRdapDomain", () => {
  it("reads the expiration event and the registrar's name", () => {
    expect(
      parseRdapDomain({
        objectClassName: "domain",
        ldhName: "EXAMPLE.COM",
        entities: [
          { roles: ["abuse"], vcardArray: ["vcard", [["fn", {}, "text", "Abuse desk"]]] },
          {
            roles: ["registrar"],
            vcardArray: [
              "vcard",
              [
                ["version", {}, "text", "4.0"],
                ["fn", {}, "text", "Cloudflare, Inc."],
              ],
            ],
          },
        ],
        events: [
          { eventAction: "registration", eventDate: "1995-08-14T04:00:00Z" },
          { eventAction: "expiration", eventDate: "2027-08-13T04:00:00Z" },
        ],
      }),
    ).toEqual({ ok: true, expiresAt: Date.UTC(2027, 7, 13, 4), registrar: "Cloudflare, Inc." });
  });

  it("explains an answer without an expiry date", () => {
    expect(
      parseRdapDomain({
        events: [{ eventAction: "registration", eventDate: "2020-01-01T00:00:00Z" }],
      }),
    ).toEqual({ ok: false, reason: "The registry publishes no expiry date" });
    expect(parseRdapDomain("<html>")).toEqual({ ok: false, reason: "Unexpected RDAP answer" });
    expect(parseRdapDomain({ events: [{ eventAction: "expiration", eventDate: "soon" }] })).toEqual(
      { ok: false, reason: "Unexpected RDAP answer" },
    );
  });
});

import { describe, expect, it } from "vite-plus/test";

import { pageStatus } from "#/contracts/status.ts";

import { renderBadge, statusBadge } from "./badge.ts";
import { renderFeed } from "./feed.ts";
import { parseFilePath } from "./http.ts";
import type { StatusSnapshot } from "./StatusPages.ts";
import { toSummary } from "./summary.ts";
import { escapeXml } from "./xml.ts";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 9, 12);
const ORIGIN = "https://status.example.com";

const snapshot: StatusSnapshot = {
  slug: "acme",
  name: "Acme & Co",
  generatedAt: NOW,
  monitors: [
    { id: "m1", name: "API", status: "down", paused: false },
    { id: "m2", name: "Web", status: "up", paused: false },
    { id: "m3", name: "Old", status: "up", paused: true },
  ],
  incidents: [
    {
      id: "i1",
      title: "Errors on <API>",
      impact: "major",
      state: "identified",
      startedAt: NOW - 2 * HOUR,
      resolvedAt: null,
      postmortemUrl: null,
      monitors: ["API"],
      updates: [
        { state: "identified", message: "Bad deploy.\nRolling back", createdAt: NOW - HOUR },
        { state: "investigating", message: "Looking", createdAt: NOW - 2 * HOUR },
      ],
    },
    {
      id: "i0",
      title: "Slow",
      impact: "minor",
      state: "resolved",
      startedAt: NOW - 48 * HOUR,
      resolvedAt: NOW - 47 * HOUR,
      postmortemUrl: "https://example.com/pm?a=1&b=2",
      monitors: ["Web"],
      updates: [{ state: "resolved", message: "Fixed", createdAt: NOW - 47 * HOUR }],
    },
  ],
  maintenance: [
    {
      id: "w1",
      title: "Database upgrade",
      description: "",
      startsAt: NOW + HOUR,
      endsAt: NOW + 2 * HOUR,
      monitors: ["API", "Web"],
    },
  ],
};

describe("pageStatus", () => {
  it("is the worst state among unpaused monitors", () => {
    expect(pageStatus([])).toEqual({ status: "none", affected: 0 });
    expect(pageStatus(snapshot.monitors)).toEqual({ status: "partial_outage", affected: 1 });
    expect(
      pageStatus([
        { status: "down", paused: false },
        { status: "up", paused: true },
      ]),
    ).toEqual({ status: "major_outage", affected: 1 });
    expect(
      pageStatus([
        { status: "degraded", paused: false },
        { status: "maintenance", paused: false },
      ]),
    ).toEqual({ status: "degraded", affected: 1 });
    expect(pageStatus([{ status: "maintenance", paused: false }])).toEqual({
      status: "maintenance",
      affected: 1,
    });
    expect(pageStatus([{ status: "down", paused: true }])).toEqual({ status: "up", affected: 0 });
  });
});

describe("escapeXml", () => {
  it("escapes markup and drops characters XML cannot hold", () => {
    expect(escapeXml(`<a href="x">'&'</a>\u0000\u0007`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&apos;&amp;&apos;&lt;/a&gt;",
    );
    expect(escapeXml("tab\tand\nline")).toBe("tab\tand\nline");
  });
});

describe("renderFeed", () => {
  const feed = renderFeed(snapshot, ORIGIN);
  const items = feed.split("<item>").slice(1);

  it("has one item per update and maintenance occurrence, newest first", () => {
    expect(items.map((item) => /<title>(.*?)<\/title>/.exec(item)?.[1])).toEqual([
      "Maintenance: Database upgrade",
      "Errors on &lt;API&gt;: Identified",
      "Errors on &lt;API&gt;: Investigating",
      "Slow: Resolved",
    ]);
    expect(items[1]).toContain(`<guid isPermaLink="false">incident/i1/${NOW - HOUR}</guid>`);
    expect(items[1]).toContain(`<pubDate>${new Date(NOW - HOUR).toUTCString()}</pubDate>`);
  });

  it("links every item to the page and itself to the feed", () => {
    expect(feed).toContain("<title>Acme &amp; Co</title>");
    expect(feed).toContain(`<atom:link href="${ORIGIN}/api/status/acme/feed.xml"`);
    for (const item of items) {
      expect(item).toContain(`<link>${ORIGIN}/status/acme</link>`);
    }
  });

  it("escapes descriptions as HTML, then as XML", () => {
    expect(items[1]).toContain(
      "<description>&lt;p&gt;Bad deploy.&lt;br&gt;Rolling back&lt;/p&gt;&lt;p&gt;Affected: API&lt;/p&gt;</description>",
    );
    // The postmortem link's `&` is escaped twice: once in the HTML, once in the XML.
    expect(items[3]).toContain("https://example.com/pm?a=1&amp;amp;b=2");
    expect(feed).not.toMatch(
      /<(?!\/?(?:\?xml|rss|channel|title|link|description|atom:link|item|guid|pubDate)\b)/,
    );
  });
});

describe("renderBadge", () => {
  it("draws the label and message with escaped text", () => {
    const badge = renderBadge("status", "a<b", "#16a34a");
    expect(badge).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="\d+" height="20"/);
    expect(badge).toContain('aria-label="status: a&lt;b"');
    expect(badge).toContain(">a&lt;b</text>");
    expect(badge).not.toContain("a<b");
  });

  it("says how the page is doing", () => {
    const badge = statusBadge(snapshot);
    expect(badge).toContain(">partial outage</text>");
    expect(badge).toContain('fill="#dc2626"');
    expect(statusBadge({ ...snapshot, monitors: [] })).toContain(">no services</text>");
  });
});

describe("toSummary", () => {
  it("has the overall status, monitors, open incidents and maintenance", () => {
    expect(toSummary(snapshot, ORIGIN)).toEqual({
      page: { name: "Acme & Co", url: `${ORIGIN}/status/acme` },
      status: "partial_outage",
      monitors: [
        { id: "m1", name: "API", status: "down" },
        { id: "m2", name: "Web", status: "up" },
        { id: "m3", name: "Old", status: "paused" },
      ],
      activeIncidents: [
        {
          id: "i1",
          title: "Errors on <API>",
          impact: "major",
          state: "identified",
          startedAt: new Date(NOW - 2 * HOUR).toISOString(),
          monitors: ["API"],
          latestUpdate: {
            state: "identified",
            message: "Bad deploy.\nRolling back",
            createdAt: new Date(NOW - HOUR).toISOString(),
          },
        },
      ],
      maintenance: [
        {
          id: "w1",
          title: "Database upgrade",
          description: "",
          active: false,
          startsAt: new Date(NOW + HOUR).toISOString(),
          endsAt: new Date(NOW + 2 * HOUR).toISOString(),
          monitors: ["API", "Web"],
        },
      ],
      generatedAt: new Date(NOW).toISOString(),
    });
  });
});

describe("parseFilePath", () => {
  it("takes a page's slug and file name", () => {
    expect(parseFilePath("/api/status/acme-api/feed.xml")).toEqual({
      slug: "acme-api",
      file: "feed.xml",
    });
  });

  it("refuses anything that cannot be a page's file", () => {
    expect(parseFilePath("/api/status/acme")).toBeUndefined();
    expect(parseFilePath("/api/status/Acme/feed.xml")).toBeUndefined();
    expect(parseFilePath("/api/status/acme/x/feed.xml")).toBeUndefined();
  });
});

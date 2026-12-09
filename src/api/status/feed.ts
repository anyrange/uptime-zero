// A status page's RSS 2.0 feed: one item per incident update, so a feed reader shows each update as
// it is posted, and one per maintenance occurrence going on or coming up. Every item links back to
// the page. Descriptions are HTML, escaped once as HTML and once more as XML text.
import { statusPageFilePath, statusPagePath } from "#/contracts/status.ts";
import type { IncidentState } from "#/contracts/incidents.ts";

import type { StatusSnapshot } from "./StatusPages.ts";
import { escapeXml } from "./xml.ts";

const STATE_LABELS: Record<IncidentState, string> = {
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
};

interface FeedItem {
  readonly title: string;
  /** HTML. */
  readonly description: string;
  readonly guid: string;
  readonly publishedAt: number;
}

/** Plain text as an HTML paragraph, its line breaks kept. */
const paragraph = (text: string) => `<p>${escapeXml(text).replaceAll("\n", "<br>")}</p>`;

const affected = (monitors: ReadonlyArray<string>) => paragraph(`Affected: ${monitors.join(", ")}`);

/** RFC 822 dates, as RSS 2.0 wants them. */
const rfc822 = (time: number) => new Date(time).toUTCString();

function items(snapshot: StatusSnapshot): Array<FeedItem> {
  const incidentItems = snapshot.incidents.flatMap((incident) =>
    incident.updates.map((update) => ({
      title: `${incident.title}: ${STATE_LABELS[update.state]}`,
      description: [
        paragraph(update.message),
        affected(incident.monitors),
        update.state === "resolved" && incident.postmortemUrl !== null
          ? `<p><a href="${escapeXml(incident.postmortemUrl)}">Postmortem</a></p>`
          : "",
      ].join(""),
      guid: `incident/${incident.id}/${update.createdAt}`,
      publishedAt: update.createdAt,
    })),
  );
  // Dated by its start: a weekly window gets an item per occurrence.
  const maintenanceItems = snapshot.maintenance.map((window) => ({
    title: `Maintenance: ${window.title}`,
    description: [
      paragraph(`${rfc822(window.startsAt)} to ${rfc822(window.endsAt)}`),
      window.description === "" ? "" : paragraph(window.description),
      affected(window.monitors),
    ].join(""),
    guid: `maintenance/${window.id}/${window.startsAt}`,
    publishedAt: window.startsAt,
  }));
  return [...incidentItems, ...maintenanceItems].sort((a, b) => b.publishedAt - a.publishedAt);
}

/** The feed of `snapshot`'s page, with absolute links on `origin` (`https://status.example.com`). */
export function renderFeed(snapshot: StatusSnapshot, origin: string): string {
  const link = escapeXml(`${origin}${statusPagePath(snapshot.slug)}`);
  const self = escapeXml(`${origin}${statusPageFilePath(snapshot.slug, "feed")}`);
  const title = escapeXml(snapshot.name);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">`,
    `<channel>`,
    `<title>${title}</title>`,
    `<link>${link}</link>`,
    `<description>${escapeXml(`Incidents and maintenance for ${snapshot.name}`)}</description>`,
    `<atom:link href="${self}" rel="self" type="application/rss+xml"/>`,
    ...items(snapshot).map((item) =>
      [
        `<item>`,
        `<title>${escapeXml(item.title)}</title>`,
        `<link>${link}</link>`,
        `<guid isPermaLink="false">${escapeXml(item.guid)}</guid>`,
        `<pubDate>${rfc822(item.publishedAt)}</pubDate>`,
        `<description>${escapeXml(item.description)}</description>`,
        `</item>`,
      ].join(""),
    ),
    `</channel>`,
    `</rss>`,
  ].join("\n");
}

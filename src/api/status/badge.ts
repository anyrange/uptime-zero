// A status page's badge: a small SVG in the style of shields.io, "status | operational", coloured
// by the page's overall status, for READMEs and other sites.
import { pageStatus } from "#/contracts/status.ts";
import type { PageStatus } from "#/contracts/status.ts";

import type { StatusSnapshot } from "./StatusPages.ts";
import { escapeXml } from "./xml.ts";

/** The badge's words and colour per status: the app's light-theme status colours (DESIGN.md). */
const BADGES: Record<PageStatus, { readonly message: string; readonly color: string }> = {
  up: { message: "operational", color: "#16a34a" },
  degraded: { message: "degraded", color: "#d97706" },
  partial_outage: { message: "partial outage", color: "#dc2626" },
  major_outage: { message: "major outage", color: "#dc2626" },
  maintenance: { message: "maintenance", color: "#2563eb" },
  none: { message: "no services", color: "#737373" },
};

const LABEL = "status";
const LABEL_COLOR = "#404040";
const PADDING = 6;

/**
 * About how wide `text` is in 11px Verdana. The text is then fit to exactly this width
 * (`textLength`), so a renderer with another font still fills its half of the badge.
 */
export function textWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    width += /[ijl.,:;!|' ]/.test(char)
      ? 3.5
      : /[frt()-]/.test(char)
        ? 4.5
        : /[mw]/.test(char)
          ? 9.5
          : /[A-Z]/.test(char)
            ? 7.5
            : 6.6;
  }
  return Math.round(width);
}

const text = (content: string, center: number, length: number) =>
  `<text x="${center}" y="14" textLength="${length}">${escapeXml(content)}</text>`;

/** A two-part badge: a grey label on the left, the coloured message on the right. */
export function renderBadge(label: string, message: string, color: string): string {
  const labelText = textWidth(label);
  const messageText = textWidth(message);
  const labelWidth = labelText + 2 * PADDING;
  const messageWidth = messageText + 2 * PADDING;
  const width = labelWidth + messageWidth;
  const title = escapeXml(`${label}: ${message}`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${title}">`,
    `<title>${title}</title>`,
    `<clipPath id="r"><rect width="${width}" height="20" rx="3" fill="#fff"/></clipPath>`,
    `<g clip-path="url(#r)">`,
    `<rect width="${labelWidth}" height="20" fill="${LABEL_COLOR}"/>`,
    `<rect x="${labelWidth}" width="${messageWidth}" height="20" fill="${escapeXml(color)}"/>`,
    `</g>`,
    `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">`,
    text(label, labelWidth / 2, labelText),
    text(message, labelWidth + messageWidth / 2, messageText),
    `</g>`,
    `</svg>`,
  ].join("");
}

/** The page's badge, from its monitors' statuses. */
export function statusBadge(snapshot: StatusSnapshot): string {
  const { message, color } = BADGES[pageStatus(snapshot.monitors).status];
  return renderBadge(LABEL, message, color);
}

// Status page helpers: a fresh page, the address a name suggests, reading a logo file, what a save
// came to, and the links and snippets that share a page.
import * as Cause from "effect/Cause";
import * as Exit from "effect/Exit";

import { MAX_LOGO_LENGTH, statusPageFilePath, statusPagePath } from "#/contracts/status.ts";
import type { StatusPageInput } from "#/contracts/status.ts";

export const newStatusPage: StatusPageInput = {
  name: "",
  slug: "",
  enabled: true,
  logo: null,
  showPoweredBy: true,
  monitorIds: [],
};

/** The slug a page name suggests: "Acme API (EU)" becomes "acme-api-eu". */
export function slugFromName(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"]);

/** The file as a data URL for `StatusPageLogo`, or why it cannot be one. */
export async function readLogo(file: File): Promise<string | "unsupported" | "too-large"> {
  if (!LOGO_TYPES.has(file.type)) {
    return "unsupported";
  }
  // An unreadable file resolves as unsupported: the form has one message for "not this file".
  const url = await new Promise<string | undefined>((resolve) => {
    const reader = new FileReader();
    reader.addEventListener("load", () =>
      resolve(typeof reader.result === "string" ? reader.result : undefined),
    );
    reader.addEventListener("error", () => resolve(undefined));
    reader.readAsDataURL(file);
  });
  if (url === undefined) {
    return "unsupported";
  }
  return url.length > MAX_LOGO_LENGTH ? "too-large" : url;
}

/** How saving went: the form stays open on anything but `ok`. */
export type StatusPageSaveResult = "ok" | "slug-taken" | "failed";

export function saveResult(exit: Exit.Exit<unknown, unknown>): StatusPageSaveResult {
  if (Exit.isSuccess(exit)) {
    return "ok";
  }
  const error = Cause.squash(exit.cause);
  return typeof error === "object" &&
    error !== null &&
    "_tag" in error &&
    error._tag === "StatusPageSlugTaken"
    ? "slug-taken"
    : "failed";
}

/** `text` inside a double-quoted HTML attribute. */
const escapeAttribute = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

/**
 * A page's public addresses on `origin`, and the badge as Markdown and as HTML for other sites, each
 * linking to the page. `alt` is the badge's text for screen readers.
 */
export function shareLinks(origin: string, slug: string, alt: string) {
  const page = `${origin}${statusPagePath(slug)}`;
  const badge = `${origin}${statusPageFilePath(slug, "badge")}`;
  return {
    page,
    feed: `${origin}${statusPageFilePath(slug, "feed")}`,
    summary: `${origin}${statusPageFilePath(slug, "summary")}`,
    badge,
    // Markdown has no escape for `]` in link text that every renderer honours, so it is dropped.
    markdown: `[![${alt.replaceAll(/[[\]]/g, "")}](${badge})](${page})`,
    html: `<a href="${escapeAttribute(page)}"><img src="${escapeAttribute(badge)}" alt="${escapeAttribute(alt)}"></a>`,
  };
}

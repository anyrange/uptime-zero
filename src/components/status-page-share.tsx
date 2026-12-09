// A status page's public files and snippets, each with a copy button: the RSS feed, the badge (as
// Markdown, with a preview while the page is live), the badge as HTML for other sites, and the
// JSON summary.
import { CopyIcon } from "@phosphor-icons/react";

import { Section, SectionHeader, SectionHint, SectionTitle } from "#/components/section.tsx";
import { Button } from "#/components/ui/button.tsx";
import type { StatusPage } from "#/contracts/status.ts";
import { copyText } from "#/lib/clipboard.ts";
import { shareLinks } from "#/lib/status-pages.ts";
import { m } from "#/paraglide/messages.js";

export function StatusPageShare({ page }: { readonly page: StatusPage }) {
  const links = shareLinks(
    window.location.origin,
    page.slug,
    m.status_page_named({ name: page.name }),
  );
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.status_page_share()}</SectionTitle>
        <SectionHint>{m.status_page_share_hint()}</SectionHint>
      </SectionHeader>
      <div className="divide-y overflow-hidden rounded-lg border">
        <ShareRow value={links.feed}>
          <ShareLabel>{m.status_page_share_feed()}</ShareLabel>
        </ShareRow>
        <ShareRow value={links.markdown}>
          <ShareLabel>{m.status_page_share_badge()}</ShareLabel>
          {page.enabled && <img src={links.badge} alt="" className="h-5 shrink-0" />}
        </ShareRow>
        <ShareRow value={links.html}>
          <ShareLabel>{m.status_page_share_embed()}</ShareLabel>
        </ShareRow>
        <ShareRow value={links.summary}>
          <ShareLabel>{m.status_page_share_json()}</ShareLabel>
        </ShareRow>
      </div>
    </Section>
  );
}

/** One shared value: what it is (the children), the value itself, and its copy button. */
function ShareRow(props: { readonly value: string; readonly children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      {props.children}
      <code className="min-w-0 flex-1 truncate font-mono text-xs" title={props.value}>
        {props.value}
      </code>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={m.copy()}
        onClick={() => void copyText(props.value)}
      >
        <CopyIcon />
      </Button>
    </div>
  );
}

function ShareLabel(props: { readonly children: React.ReactNode }) {
  return <span className="w-16 shrink-0 text-sm text-muted-foreground">{props.children}</span>;
}

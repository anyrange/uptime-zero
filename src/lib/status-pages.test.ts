import { describe, expect, it } from "vite-plus/test";

import { shareLinks } from "./status-pages.ts";

describe("shareLinks", () => {
  const links = shareLinks("https://status.example.com", "acme", 'Acme "A&B" [EU] status');

  it("has the page's public addresses", () => {
    expect(links.page).toBe("https://status.example.com/status/acme");
    expect(links.feed).toBe("https://status.example.com/api/status/acme/feed.xml");
    expect(links.summary).toBe("https://status.example.com/api/status/acme/summary.json");
  });

  it("writes the badge as Markdown and HTML linking to the page", () => {
    expect(links.markdown).toBe(
      '[![Acme "A&B" EU status](https://status.example.com/api/status/acme/badge.svg)](https://status.example.com/status/acme)',
    );
    expect(links.html).toBe(
      '<a href="https://status.example.com/status/acme"><img src="https://status.example.com/api/status/acme/badge.svg" alt="Acme &quot;A&amp;B&quot; [EU] status"></a>',
    );
  });
});

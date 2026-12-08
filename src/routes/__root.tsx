import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { createRootRoute, HeadContent, Link, Outlet } from "@tanstack/react-router";

import { Page } from "#/components/page.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import { m } from "#/paraglide/messages.js";

export const Route = createRootRoute({
  head: () => ({ meta: [{ title: m.app_name() }] }),
  component: Root,
  notFoundComponent: NotFound,
});

function Root() {
  return (
    <>
      {/* React hoists the <title> it renders into <head>; the deepest route's title wins. */}
      <HeadContent />
      <Outlet />
    </>
  );
}

function NotFound() {
  return (
    <Page>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MagnifyingGlassIcon />
          </EmptyMedia>
          <EmptyTitle>{m.not_found_title()}</EmptyTitle>
          <EmptyDescription>{m.not_found_description()}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" nativeButton={false} render={<Link to="/" />}>
            {m.not_found_back()}
          </Button>
        </EmptyContent>
      </Empty>
    </Page>
  );
}

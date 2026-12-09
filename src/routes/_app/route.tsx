// Everything behind sign-in: the sidebar shell around each screen. The session is checked before
// the shell renders, and the sidebar's data is loaded with it. A session that runs out later
// reaches `/login` through `ResultView`.
import { createFileRoute, Link, Outlet, redirect, useMatches } from "@tanstack/react-router";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { Fragment, useState } from "react";

import { AppSidebar } from "#/components/app-sidebar.tsx";
import { CommandMenu } from "#/components/command-menu.tsx";
import { ShellPending } from "#/components/pending-screen.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "#/components/ui/breadcrumb.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Kbd, KbdGroup } from "#/components/ui/kbd.tsx";
import { Separator } from "#/components/ui/separator.tsx";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "#/components/ui/sidebar.tsx";
import {
  failureTag,
  incidentsAtom,
  monitorsAtom,
  outagesAtom,
  preload,
  sessionAtom,
  statusPagesAtom,
} from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app")({
  // Runs on every navigation: a session already confirmed is not asked again.
  beforeLoad: async () => {
    if (failureTag(await preload(sessionAtom, { revalidate: false })) === "Unauthorized") {
      redirect({ to: "/login", throw: true });
    }
  },
  loader: () =>
    Promise.all([
      preload(monitorsAtom),
      preload(outagesAtom),
      preload(incidentsAtom),
      preload(statusPagesAtom),
    ]),
  pendingComponent: ShellPending,
  component: AppLayout,
});

function AppLayout() {
  const [searching, setSearching] = useState(false);
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-1 data-vertical:h-4 data-vertical:self-center"
          />
          <Crumbs />
          <Button
            variant="outline"
            size="sm"
            className="ml-auto gap-2 text-muted-foreground sm:w-56 sm:justify-start"
            aria-label={m.search()}
            onClick={() => setSearching(true)}
          >
            <MagnifyingGlassIcon />
            <span className="hidden sm:inline">{m.search_trigger()}</span>
            <KbdGroup className="ml-auto hidden sm:inline-flex">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </KbdGroup>
          </Button>
        </header>
        <Outlet />
      </SidebarInset>
      <CommandMenu open={searching} onOpenChange={setSearching} />
    </SidebarProvider>
  );
}

/** One crumb per matched route that declares `staticData.crumb`; the last is the current page. */
function Crumbs() {
  const crumbs = useMatches().flatMap((match) => {
    const Crumb = match.staticData.crumb;
    return Crumb === undefined ? [] : [{ id: match.id, pathname: match.pathname, Crumb }];
  });
  return (
    <Breadcrumb>
      <BreadcrumbList className="font-mono">
        {crumbs.map(({ id, pathname, Crumb }, index) => (
          <Fragment key={id}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {index === crumbs.length - 1 ? (
                <BreadcrumbPage>
                  <Crumb />
                </BreadcrumbPage>
              ) : (
                <BreadcrumbLink render={<Link to={pathname} />}>
                  <Crumb />
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

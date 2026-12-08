// Everything behind sign-in: the sidebar shell around each screen. The session check is an RPC,
// so an expired cookie lands here too.
import { useAtomValue } from "@effect/atom-react";
import { createFileRoute, Link, Outlet, useMatches } from "@tanstack/react-router";
import { Fragment, useState } from "react";

import { AppSidebar } from "#/components/app-sidebar.tsx";
import { CommandMenu } from "#/components/command-menu.tsx";
import { ResultView } from "#/components/result-view.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "#/components/ui/breadcrumb.tsx";
import { Separator } from "#/components/ui/separator.tsx";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "#/components/ui/sidebar.tsx";
import { sessionAtom } from "#/lib/rpc.ts";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const session = useAtomValue(sessionAtom);
  const [searching, setSearching] = useState(false);
  return (
    <ResultView result={session}>
      {() => (
        <SidebarProvider>
          <AppSidebar onSearch={() => setSearching(true)} />
          <SidebarInset>
            <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
              <SidebarTrigger className="-ml-1" />
              <Separator
                orientation="vertical"
                className="mr-1 data-vertical:h-4 data-vertical:self-center"
              />
              <Crumbs />
            </header>
            <Outlet />
          </SidebarInset>
          <CommandMenu open={searching} onOpenChange={setSearching} />
        </SidebarProvider>
      )}
    </ResultView>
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

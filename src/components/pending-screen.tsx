// What a screen shows while its route loader waits on data, in the shape of the real layout. The
// router only renders these when loading runs long (`pendingMs`); a fast load shows nothing.
import { Page } from "#/components/page.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarProvider,
} from "#/components/ui/sidebar.tsx";
import { Skeleton } from "#/components/ui/skeleton.tsx";
import { m } from "#/paraglide/messages.js";

/** A screen inside the app shell: heading, a strip of figures, then a table. */
export function PagePending() {
  return (
    <Page>
      <div className="flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-[74px] w-full" />
      <Skeleton className="h-64 w-full" />
    </Page>
  );
}

/** The whole app shell on first load, before the session and sidebar data arrive. */
export function ShellPending() {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="h-14 justify-center border-b px-3">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="" className="size-7 rounded-md" />
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-medium">{m.app_name()}</span>
              <span className="font-mono text-xs text-muted-foreground">{m.app_tagline()}</span>
            </span>
          </div>
        </SidebarHeader>
        <SidebarContent>
          {[5, 3].map((rows) => (
            <SidebarGroup key={rows}>
              <SidebarMenu>
                {Array.from({ length: rows }, (_, index) => (
                  <SidebarMenuItem key={index}>
                    <SidebarMenuSkeleton showIcon={rows === 5} />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center border-b px-4">
          <Skeleton className="h-4 w-24" />
        </header>
        <PagePending />
      </SidebarInset>
    </SidebarProvider>
  );
}

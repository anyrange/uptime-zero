// The admin app's navigation: the brand, the main pages, every monitor with its status, every
// status page, and settings. Counts come from the same atoms the pages read, so they stay in step.
import { useAtomValue } from "@effect/atom-react";
import {
  ArrowSquareOutIcon,
  BellIcon,
  CalendarBlankIcon,
  GearIcon,
  MegaphoneIcon,
  PlusIcon,
  PulseIcon,
  SquaresFourIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { Link, useLocation, useMatchRoute } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useEffect } from "react";

import { StatusDot } from "#/components/monitor-status.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "#/components/ui/sidebar.tsx";
import { incidentsAtom, monitorsAtom, outagesAtom, statusPagesAtom } from "#/lib/rpc.ts";
import { statusPagePath } from "#/lib/status-pages.ts";
import { displayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export function AppSidebar() {
  const matchRoute = useMatchRoute();
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []);
  const outages = AsyncResult.getOrElse(useAtomValue(outagesAtom), () => []);
  const incidents = AsyncResult.getOrElse(useAtomValue(incidentsAtom), () => []);
  const statusPages = AsyncResult.getOrElse(useAtomValue(statusPagesAtom), () => []);
  const openOutages = outages.filter((outage) => outage.resolvedAt === null).length;
  const openIncidents = incidents.filter((incident) => incident.resolvedAt === null).length;

  // On phones the sidebar is a sheet over the page: close it once a link has navigated.
  const { setOpenMobile } = useSidebar();
  const pathname = useLocation({ select: (location) => location.pathname });
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);

  return (
    <Sidebar>
      <SidebarHeader className="h-14 justify-center border-b px-3">
        <Link to="/" className="flex items-center gap-2.5 rounded-md">
          <img src="/logo.svg" alt="" className="size-7 rounded-md" />
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-medium">{m.app_name()}</span>
            <span className="font-mono text-xs text-muted-foreground">{m.app_tagline()}</span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/" }) !== false}
                  render={<Link to="/" />}
                >
                  <SquaresFourIcon />
                  <span>{m.nav_overview()}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/monitors" }) !== false}
                  render={<Link to="/monitors" />}
                >
                  <PulseIcon />
                  <span>{m.nav_monitors()}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/outages" }) !== false}
                  render={<Link to="/outages" />}
                >
                  <WarningIcon />
                  <span>{m.nav_outages()}</span>
                </SidebarMenuButton>
                {openOutages > 0 && (
                  <SidebarMenuBadge className="gap-1.5 tabular-nums">
                    {openOutages}
                    <span className="size-2 rounded-full bg-destructive" />
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/incidents", fuzzy: true }) !== false}
                  render={<Link to="/incidents" />}
                >
                  <MegaphoneIcon />
                  <span>{m.nav_incidents()}</span>
                </SidebarMenuButton>
                {openIncidents > 0 && (
                  <SidebarMenuBadge className="tabular-nums">{openIncidents}</SidebarMenuBadge>
                )}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/maintenance", fuzzy: true }) !== false}
                  render={<Link to="/maintenance" />}
                >
                  <CalendarBlankIcon />
                  <span>{m.nav_maintenance()}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/notifications" }) !== false}
                  render={<Link to="/notifications" />}
                >
                  <BellIcon />
                  <span>{m.nav_notifications()}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>{m.nav_monitors_count({ count: monitors.length })}</SidebarGroupLabel>
          <SidebarGroupAction title={m.monitor_new()} render={<Link to="/monitors/new" />}>
            <PlusIcon />
            <span className="sr-only">{m.monitor_new()}</span>
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {monitors.map(({ monitor }) => (
                <SidebarMenuItem key={monitor.id}>
                  <SidebarMenuButton
                    isActive={
                      matchRoute({
                        to: "/monitors/$id",
                        params: { id: monitor.id },
                        fuzzy: true,
                      }) !== false
                    }
                    render={<Link to="/monitors/$id" params={{ id: monitor.id }} />}
                  >
                    <span className="truncate">{monitor.name}</span>
                  </SidebarMenuButton>
                  <SidebarMenuBadge>
                    <StatusDot status={displayStatus(monitor)} />
                  </SidebarMenuBadge>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel
            render={<Link to="/status-pages" />}
            className="hover:text-sidebar-foreground"
          >
            {m.nav_status_pages_count({ count: statusPages.length })}
          </SidebarGroupLabel>
          <SidebarGroupAction title={m.status_page_new()} render={<Link to="/status-pages/new" />}>
            <PlusIcon />
            <span className="sr-only">{m.status_page_new()}</span>
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {statusPages.map((page) => (
                <SidebarMenuItem key={page.id}>
                  <SidebarMenuButton
                    isActive={
                      matchRoute({ to: "/status-pages/$id", params: { id: page.id } }) !== false
                    }
                    render={<Link to="/status-pages/$id" params={{ id: page.id }} />}
                  >
                    <span className={page.enabled ? "truncate" : "truncate text-muted-foreground"}>
                      {page.name}
                    </span>
                  </SidebarMenuButton>
                  {page.enabled && (
                    // The public page opens on its own: it is what visitors see, outside the app.
                    <SidebarMenuAction
                      showOnHover
                      title={m.status_page_open()}
                      render={
                        <a href={statusPagePath(page.slug)} target="_blank" rel="noreferrer" />
                      }
                    >
                      <ArrowSquareOutIcon />
                      <span className="sr-only">{m.status_page_open()}</span>
                    </SidebarMenuAction>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={matchRoute({ to: "/settings" }) !== false}
              render={<Link to="/settings" />}
            >
              <GearIcon />
              <span>{m.nav_settings()}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

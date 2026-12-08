// The admin app's navigation: the brand, search (the command menu), the sections grouped by job,
// and sign out. Counts come from the same atoms the pages read, so they stay in step.
import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import {
  ArrowSquareOutIcon,
  BrowserIcon,
  MagnifyingGlassIcon,
  PulseIcon,
  SignOutIcon,
  SquaresFourIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { Link, useMatchRoute, useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { Kbd, KbdGroup } from "#/components/ui/kbd.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "#/components/ui/sidebar.tsx";
import { incidentsAtom, monitorsAtom, sessionAtom } from "#/lib/rpc.ts";
import { signOut } from "#/lib/session.ts";
import { countByStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export function AppSidebar(props: { readonly onSearch: () => void }) {
  const matchRoute = useMatchRoute();
  const navigate = useNavigate();
  const refreshSession = useAtomRefresh(sessionAtom);
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []);
  const incidents = AsyncResult.getOrElse(useAtomValue(incidentsAtom), () => []);
  const down = countByStatus(monitors.map((summary) => summary.monitor)).down;
  const open = incidents.filter((incident) => incident.resolvedAt === null).length;

  return (
    <Sidebar>
      <SidebarHeader className="gap-3 border-b p-3">
        <Link to="/" className="flex items-center gap-2.5 rounded-md p-1">
          <img src="/logo.svg" alt="" className="size-8 rounded-md" />
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-medium">{m.app_name()}</span>
            <span className="font-mono text-xs text-muted-foreground">{m.app_tagline()}</span>
          </span>
        </Link>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={props.onSearch}
              className="bg-sidebar-accent text-muted-foreground"
            >
              <MagnifyingGlassIcon />
              <span>{m.search()}</span>
              <KbdGroup className="ml-auto">
                <Kbd>⌘</Kbd>
                <Kbd>K</Kbd>
              </KbdGroup>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="font-mono">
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
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="font-sans">{m.nav_group_monitor()}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/monitors", fuzzy: true }) !== false}
                  render={<Link to="/monitors" />}
                >
                  <PulseIcon />
                  <span>{m.nav_monitors()}</span>
                </SidebarMenuButton>
                {monitors.length > 0 && (
                  <SidebarMenuBadge className="gap-1.5 tabular-nums">
                    {monitors.length}
                    <span
                      className={
                        down > 0
                          ? "size-2 rounded-full bg-destructive"
                          : "size-2 rounded-full bg-success"
                      }
                    />
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="font-sans">{m.nav_group_respond()}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={matchRoute({ to: "/incidents" }) !== false}
                  render={<Link to="/incidents" />}
                >
                  <WarningIcon />
                  <span>{m.nav_incidents()}</span>
                </SidebarMenuButton>
                {open > 0 && (
                  <SidebarMenuBadge className="gap-1.5 tabular-nums">
                    {open}
                    <span className="size-2 rounded-full bg-destructive" />
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="font-sans">{m.nav_group_communicate()}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                {/* The public page opens on its own: it is what visitors see, outside the app. */}
                <SidebarMenuButton render={<a href="/status" target="_blank" rel="noreferrer" />}>
                  <BrowserIcon />
                  <span>{m.nav_status_page()}</span>
                  <ArrowSquareOutIcon className="ml-auto text-muted-foreground" />
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t font-mono">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={async () => {
                await signOut();
                refreshSession();
                await navigate({ to: "/login" });
              }}
            >
              <SignOutIcon />
              <span>{m.sign_out()}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

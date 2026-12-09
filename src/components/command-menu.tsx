// ⌘K: jump to any screen, monitor or status page by typing.
import { useAtomValue } from "@effect/atom-react";
import {
  BellIcon,
  CalendarBlankIcon,
  BrowserIcon,
  GearIcon,
  MegaphoneIcon,
  PlusIcon,
  PulseIcon,
  SquaresFourIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useEffect } from "react";

import { StatusDot } from "#/components/monitor-status.tsx";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "#/components/ui/command.tsx";
import { monitorTarget } from "#/lib/monitor-target.ts";
import { monitorsAtom, statusPagesAtom } from "#/lib/rpc.ts";
import { statusPagePath } from "#/lib/status-pages.ts";
import { displayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export function CommandMenu(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const { open, onOpenChange } = props;
  const navigate = useNavigate();
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []);
  const statusPages = AsyncResult.getOrElse(useAtomValue(statusPagesAtom), () => []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const go = (to: () => Promise<void>) => () => {
    onOpenChange(false);
    void to();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={m.search()}
      description={m.search_description()}
    >
      {/* This CommandDialog is only the dialog: cmdk's items need a Command around them. */}
      <Command>
        <CommandInput placeholder={m.search_placeholder()} />
        <CommandList>
          <CommandEmpty>{m.search_empty()}</CommandEmpty>
          <CommandGroup heading={m.search_pages()}>
            <CommandItem onSelect={go(() => navigate({ to: "/" }))}>
              <SquaresFourIcon />
              {m.nav_overview()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/monitors" }))}>
              <PulseIcon />
              {m.nav_monitors()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/monitors/new" }))}>
              <PlusIcon />
              {m.monitor_new()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/outages" }))}>
              <WarningIcon />
              {m.nav_outages()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/incidents" }))}>
              <MegaphoneIcon />
              {m.nav_incidents()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/maintenance" }))}>
              <CalendarBlankIcon />
              {m.nav_maintenance()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/notifications" }))}>
              <BellIcon />
              {m.nav_notifications()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/settings" }))}>
              <GearIcon />
              {m.nav_settings()}
            </CommandItem>
            <CommandItem onSelect={go(() => navigate({ to: "/status-pages" }))}>
              <BrowserIcon />
              {m.nav_status_pages()}
            </CommandItem>
          </CommandGroup>
          {monitors.length > 0 && (
            <CommandGroup heading={m.nav_monitors()}>
              {monitors.map(({ monitor }) => (
                <CommandItem
                  key={monitor.id}
                  // Search matches the name and what it watches.
                  value={`${monitor.name} ${monitorTarget(monitor)}`}
                  onSelect={go(() => navigate({ to: "/monitors/$id", params: { id: monitor.id } }))}
                >
                  <StatusDot status={displayStatus(monitor)} />
                  <span className="truncate">{monitor.name}</span>
                  {/* The shortcut slot sits on the right and hides the item's check icon. */}
                  <CommandShortcut className="truncate font-mono tracking-normal">
                    {monitorTarget(monitor)}
                  </CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {statusPages.length > 0 && (
            <CommandGroup heading={m.nav_status_pages()}>
              {statusPages.map((page) => (
                <CommandItem
                  key={page.id}
                  value={`${page.name} ${page.slug}`}
                  onSelect={go(() =>
                    navigate({ to: "/status-pages/$id", params: { id: page.id } }),
                  )}
                >
                  <BrowserIcon />
                  <span className="truncate">{page.name}</span>
                  <CommandShortcut className="truncate font-mono tracking-normal">
                    {statusPagePath(page.slug)}
                  </CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}

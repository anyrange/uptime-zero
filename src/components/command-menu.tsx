// ⌘K: jump to any screen or monitor by typing.
import { useAtomValue } from "@effect/atom-react";
import {
  BrowserIcon,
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
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "#/components/ui/command.tsx";
import { monitorsAtom } from "#/lib/rpc.ts";
import { displayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export function CommandMenu(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const { open, onOpenChange } = props;
  const navigate = useNavigate();
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []);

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
          <CommandItem onSelect={go(() => navigate({ to: "/incidents" }))}>
            <WarningIcon />
            {m.nav_incidents()}
          </CommandItem>
          <CommandItem
            onSelect={go(async () => {
              window.open("/status", "_blank", "noreferrer");
            })}
          >
            <BrowserIcon />
            {m.nav_status_page()}
          </CommandItem>
        </CommandGroup>
        {monitors.length > 0 && (
          <CommandGroup heading={m.nav_monitors()}>
            {monitors.map(({ monitor }) => (
              <CommandItem
                key={monitor.id}
                // Search matches the name and the URL.
                value={`${monitor.name} ${monitor.url}`}
                onSelect={go(() => navigate({ to: "/monitors/$id", params: { id: monitor.id } }))}
              >
                <StatusDot status={displayStatus(monitor)} />
                <span className="truncate">{monitor.name}</span>
                <span className="ml-auto truncate font-mono text-xs text-muted-foreground">
                  {monitor.url}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}

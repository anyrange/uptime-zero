// The public status page. Anyone can open it; it shows the monitors marked public: an overall
// banner, then each service with 30 days of daily bars (DESIGN.md, "Status banner").
import { useAtomValue } from "@effect/atom-react";
import { CheckIcon, MinusIcon, XIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";

import { DayBars } from "#/components/check-bars.tsx";
import { statusLabel } from "#/components/monitor-status.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import { STATUS_PAGE_DAYS } from "#/contracts/status.ts";
import type { StatusMonitor } from "#/contracts/status.ts";
import { formatDateTime, formatPercent } from "#/lib/format.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { statusPageAtom } from "#/lib/rpc.ts";
import { displayStatus } from "#/lib/stats.ts";
import type { DisplayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/status")({
  head: () => ({ meta: [{ title: m.status_page_title() }] }),
  component: StatusPage,
});

function StatusPage() {
  const result = useAtomValue(statusPageAtom);
  useRefreshEvery(statusPageAtom);

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center gap-2.5 px-4">
          <img src="/logo.svg" alt="" className="size-7 rounded-md" />
          <span className="text-sm font-medium">{m.app_name()}</span>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-medium">{m.status_page_title()}</h1>
          <p className="text-muted-foreground">{m.status_page_description()}</p>
        </div>
        <ResultView result={result}>
          {(page) => {
            const live = page.monitors.filter((monitor) => !monitor.paused);
            const down = live.filter((monitor) => monitor.status === "down").length;
            const tone = page.monitors.length === 0 ? "none" : down > 0 ? "down" : "up";
            return (
              <>
                <div
                  className={cn(
                    "flex items-center gap-3 rounded-lg border p-3",
                    tone === "up" && "border-success/20 bg-success/10",
                    tone === "down" && "border-destructive/20 bg-destructive/10",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full text-background",
                      tone === "up" && "bg-success",
                      tone === "down" && "bg-destructive",
                      tone === "none" && "bg-muted-foreground",
                    )}
                  >
                    {tone === "down" ? (
                      <XIcon weight="bold" className="size-4" />
                    ) : tone === "up" ? (
                      <CheckIcon weight="bold" className="size-4" />
                    ) : (
                      <MinusIcon weight="bold" className="size-4" />
                    )}
                  </span>
                  <strong className="flex-1 text-xl font-semibold">
                    {tone === "down"
                      ? m.status_page_some_down({ count: down })
                      : tone === "up"
                        ? m.status_page_all_up()
                        : m.status_page_empty_title()}
                  </strong>
                  <time
                    dateTime={new Date(page.generatedAt).toISOString()}
                    className="hidden font-mono text-xs text-muted-foreground sm:block"
                  >
                    {formatDateTime(page.generatedAt)}
                  </time>
                </div>

                {page.monitors.length === 0 ? (
                  <EmptyRow>
                    {m.status_page_empty_title()}
                    <EmptyRowHint>{m.status_page_empty()}</EmptyRowHint>
                  </EmptyRow>
                ) : (
                  <div className="flex flex-col gap-8">
                    {page.monitors.map((monitor) => (
                      <ServiceRow key={monitor.id} monitor={monitor} now={page.generatedAt} />
                    ))}
                  </div>
                )}
              </>
            );
          }}
        </ResultView>
      </main>
      <footer className="border-t py-4 text-center text-sm text-muted-foreground">
        {m.status_page_powered_by()}{" "}
        <span className="font-medium text-foreground">{m.app_name()}</span>
      </footer>
    </div>
  );
}

const iconClass: Record<DisplayStatus, string> = {
  up: "bg-success",
  down: "bg-destructive",
  pending: "bg-muted-foreground",
  paused: "bg-warning",
};

function ServiceRow({ monitor, now }: { readonly monitor: StatusMonitor; readonly now: number }) {
  const status = displayStatus(monitor);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="truncate font-medium">{monitor.name}</h2>
        <span className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-sm text-muted-foreground tabular-nums">
            {monitor.uptime === null ? statusLabel(status) : formatPercent(monitor.uptime)}
          </span>
          <span
            role="img"
            aria-label={statusLabel(status)}
            className={cn(
              "grid size-4 place-items-center rounded-full text-background",
              iconClass[status],
            )}
          >
            {status === "down" ? (
              <XIcon weight="bold" className="size-2.5" />
            ) : status === "up" ? (
              <CheckIcon weight="bold" className="size-2.5" />
            ) : (
              <MinusIcon weight="bold" className="size-2.5" />
            )}
          </span>
        </span>
      </div>
      <DayBars days={monitor.days} count={STATUS_PAGE_DAYS} now={now} className="h-12" />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{m.status_page_days_ago({ count: STATUS_PAGE_DAYS })}</span>
        <span>{m.status_page_today()}</span>
      </div>
    </section>
  );
}

// A public status page. Anyone can open an enabled one: its name and logo, an overall banner, then
// each listed service with 30 days of daily bars (DESIGN.md, "Status banner").
import { useAtomValue } from "@effect/atom-react";
import {
  CheckIcon,
  ExclamationMarkIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { DayBars } from "#/components/check-bars.tsx";
import { statusLabel } from "#/components/monitor-status.tsx";
import { ErrorState, LoadingState } from "#/components/result-view.tsx";
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import { STATUS_PAGE_DAYS } from "#/contracts/status.ts";
import type { PublicStatusPage, StatusMonitor } from "#/contracts/status.ts";
import { formatDateTime, formatPercent } from "#/lib/format.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { failureTag, preload, publicStatusPageAtom } from "#/lib/rpc.ts";
import { displayStatus } from "#/lib/stats.ts";
import type { DisplayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

/** Where "Powered by Uptime Zero" points. */
const PROJECT_URL = "https://github.com/anyrange/uptime-zero";

export const Route = createFileRoute("/status/$slug")({
  loader: ({ params }) => preload(publicStatusPageAtom(params.slug)),
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData !== undefined && AsyncResult.isSuccess(loaderData)
            ? loaderData.value.name
            : m.status_page_title(),
      },
    ],
  }),
  pendingComponent: () => (
    <Frame>
      <LoadingState />
    </Frame>
  ),
  component: StatusPageRoute,
});

function StatusPageRoute() {
  const { slug } = Route.useParams();
  const atom = publicStatusPageAtom(slug);
  const result = useAtomValue(atom);
  useRefreshEvery(atom);

  if (AsyncResult.isSuccess(result)) {
    return <StatusPageView page={result.value} />;
  }
  return (
    <Frame>
      {AsyncResult.isFailure(result) && !result.waiting ? (
        failureTag(result) === "StatusPageNotFound" ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MagnifyingGlassIcon />
              </EmptyMedia>
              <EmptyTitle>{m.status_page_not_found_title()}</EmptyTitle>
              <EmptyDescription>{m.status_page_not_found_description()}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ErrorState />
        )
      ) : (
        <LoadingState />
      )}
    </Frame>
  );
}

/** The page around its content: the brand on top, the content, and the optional footer. */
function Frame(props: {
  readonly brand?: { readonly name: string; readonly logo: string | null };
  readonly showPoweredBy?: boolean;
  readonly children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center gap-2.5 px-4">
          {props.brand !== undefined && (
            <>
              <img
                src={props.brand.logo ?? "/logo.svg"}
                alt=""
                className="size-7 rounded-md object-contain"
              />
              <span className="truncate text-sm font-medium">{props.brand.name}</span>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-8">
        {props.children}
      </main>
      {props.showPoweredBy === true && (
        <footer className="border-t py-4 text-center text-sm text-muted-foreground">
          {m.status_page_powered_by()}{" "}
          <a
            href={PROJECT_URL}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            {m.app_name()}
          </a>
        </footer>
      )}
    </div>
  );
}

function StatusPageView({ page }: { readonly page: PublicStatusPage }) {
  const live = page.monitors.filter((monitor) => !monitor.paused);
  const down = live.filter((monitor) => monitor.status === "down").length;
  const degraded = live.filter((monitor) => monitor.status === "degraded").length;
  const tone =
    page.monitors.length === 0 ? "none" : down > 0 ? "down" : degraded > 0 ? "degraded" : "up";
  return (
    <Frame brand={page} showPoweredBy={page.showPoweredBy}>
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-medium">{page.name}</h1>
        <p className="text-muted-foreground">{m.status_page_description()}</p>
      </div>
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg border p-3",
          tone === "up" && "border-success/20 bg-success/10",
          tone === "degraded" && "border-warning/20 bg-warning/10",
          tone === "down" && "border-destructive/20 bg-destructive/10",
        )}
      >
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-full text-background",
            tone === "up" && "bg-success",
            tone === "degraded" && "bg-warning",
            tone === "down" && "bg-destructive",
            tone === "none" && "bg-muted-foreground",
          )}
        >
          {tone === "none" ? (
            <MinusIcon weight="bold" className="size-4" />
          ) : (
            <StatusIcon status={tone} className="size-4" />
          )}
        </span>
        <strong className="flex-1 text-xl font-semibold">
          {tone === "down"
            ? m.status_page_some_down({ count: down })
            : tone === "degraded"
              ? m.status_page_some_degraded({ count: degraded })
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
    </Frame>
  );
}

const iconClass: Record<DisplayStatus, string> = {
  up: "bg-success",
  degraded: "bg-warning",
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
            <StatusIcon status={status} className="size-2.5" />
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

/** The glyph inside a status circle: a check, a mark for degraded, a cross, or a dash. */
function StatusIcon(props: { readonly status: DisplayStatus; readonly className: string }) {
  switch (props.status) {
    case "up":
      return <CheckIcon weight="bold" className={props.className} />;
    case "degraded":
      return <ExclamationMarkIcon weight="bold" className={props.className} />;
    case "down":
      return <XIcon weight="bold" className={props.className} />;
    default:
      return <MinusIcon weight="bold" className={props.className} />;
  }
}

// A public status page. Anyone can open an enabled one: its name and logo, an overall banner, open
// incidents and maintenance, each listed service with 30 days of daily bars, then past incidents
// (DESIGN.md, "Status banner" and "Incident card").
import { useAtomValue } from "@effect/atom-react";
import {
  CheckIcon,
  CopyIcon,
  ExclamationMarkIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  RssIcon,
  WrenchIcon,
  XIcon,
} from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { DayBars } from "#/components/check-bars.tsx";
import { IncidentDot, incidentTone } from "#/components/incident-status.tsx";
import { IncidentTimeline } from "#/components/incident-timeline.tsx";
import { statusLabel } from "#/components/monitor-status.tsx";
import { ErrorState, LoadingState } from "#/components/result-view.tsx";
import {
  EmptyRow,
  EmptyRowHint,
  Section,
  SectionHeader,
  SectionHint,
  SectionTitle,
} from "#/components/section.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { pageStatus, STATUS_PAGE_DAYS, statusPageFilePath } from "#/contracts/status.ts";
import type {
  ActiveStatusIncident,
  PublicStatusPage,
  StatusIncident,
  StatusMaintenance,
  StatusMonitor,
} from "#/contracts/status.ts";
import {
  formatDate,
  formatDateTime,
  formatDateTimeRange,
  formatDuration,
  formatList,
  formatPercent,
} from "#/lib/format.ts";
import { copyText } from "#/lib/clipboard.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { failureTag, preload, publicStatusPageAtom, shownValue } from "#/lib/rpc.ts";
import { displayStatus } from "#/lib/stats.ts";
import type { DisplayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

/** Where "Powered by Uptime Zero" points. */
const PROJECT_URL = "https://github.com/anyrange/uptime-zero";

export const Route = createFileRoute("/status/$slug")({
  loader: ({ params }) => preload(publicStatusPageAtom(params.slug)),
  head: ({ loaderData, params }) => ({
    // Feed readers given the page's address find its feed here.
    links: [
      {
        rel: "alternate",
        type: "application/rss+xml",
        href: statusPageFilePath(params.slug, "feed"),
      },
    ],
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

  const shown = shownValue(result);
  if (Option.isSome(shown)) {
    return <StatusPageView page={shown.value} slug={slug} />;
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

/**
 * The page around its content: the brand and "Get updates" on top, the content, and the optional
 * footer.
 */
function Frame(props: {
  readonly brand?: { readonly name: string; readonly logo: string | null };
  /** The page's slug once it loaded, for its feed. */
  readonly slug?: string;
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
          {props.slug !== undefined && <GetUpdates slug={props.slug} />}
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

function StatusPageView({
  page,
  slug,
}: {
  readonly page: PublicStatusPage;
  readonly slug: string;
}) {
  const { status, affected } = pageStatus(page.monitors);
  const tone =
    status === "partial_outage" || status === "major_outage"
      ? "down"
      : status === "degraded" || status === "maintenance" || status === "none"
        ? status
        : "up";
  return (
    <Frame brand={page} slug={slug} showPoweredBy={page.showPoweredBy}>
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
          tone === "maintenance" && "border-maintenance/20 bg-maintenance/10",
        )}
      >
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-full text-background",
            tone === "up" && "bg-success",
            tone === "degraded" && "bg-warning",
            tone === "down" && "bg-destructive",
            tone === "maintenance" && "bg-maintenance",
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
            ? m.status_page_some_down({ count: affected })
            : tone === "degraded"
              ? m.status_page_some_degraded({ count: affected })
              : tone === "maintenance"
                ? m.status_page_some_maintenance({ count: affected })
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

      {page.activeIncidents.map((incident) => (
        <ActiveIncident key={incident.id} incident={incident} />
      ))}
      {page.maintenance.map((window) => (
        <MaintenanceNotice key={window.id} window={window} now={page.generatedAt} />
      ))}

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

      <PastIncidents incidents={page.pastIncidents} />
    </Frame>
  );
}

/** The page's feed: open it in a reader, or copy its address. Email and webhooks are not offered. */
function GetUpdates({ slug }: { readonly slug: string }) {
  const feed = `${window.location.origin}${statusPageFilePath(slug, "feed")}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="ml-auto" />}>
        <RssIcon />
        {m.status_page_get_updates()}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuItem render={<a href={feed} target="_blank" rel="noreferrer" />}>
          <RssIcon />
          {m.status_page_feed_open()}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void copyText(feed)}>
          <CopyIcon />
          {m.status_page_feed_copy()}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const iconClass: Record<DisplayStatus, string> = {
  up: "bg-success",
  degraded: "bg-warning",
  down: "bg-destructive",
  pending: "bg-muted-foreground",
  maintenance: "bg-maintenance",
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
    case "maintenance":
      return <WrenchIcon weight="bold" className={props.className} />;
    default:
      return <MinusIcon weight="bold" className={props.className} />;
  }
}

const incidentPanel = {
  up: "border-success/20 bg-success/10",
  degraded: "border-warning/20 bg-warning/10",
  down: "border-destructive/20 bg-destructive/10",
} as const;

/** An open incident: its title, what it affects, its latest update, and the earlier ones. */
function ActiveIncident({ incident }: { readonly incident: ActiveStatusIncident }) {
  const [latest, ...earlier] = incident.updates;
  return (
    <section
      className={cn(
        "flex flex-col gap-3 rounded-lg border p-4",
        incidentPanel[incidentTone(incident)],
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="font-medium">{incident.title}</h2>
        <span className="text-sm text-muted-foreground">{formatList(incident.monitors)}</span>
      </div>
      {latest !== undefined && <IncidentTimeline updates={[latest]} />}
      {earlier.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            {m.status_page_earlier_updates({ count: earlier.length })}
          </summary>
          <div className="pt-3">
            <IncidentTimeline updates={earlier} />
          </div>
        </details>
      )}
    </section>
  );
}

/** Maintenance going on or coming up: what, when, and which services. */
function MaintenanceNotice(props: { readonly window: StatusMaintenance; readonly now: number }) {
  const { window } = props;
  return (
    <section className="flex flex-col gap-1 rounded-lg border border-maintenance/20 bg-maintenance/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 font-medium">
          <WrenchIcon className="size-4" />
          {window.title}
        </h2>
        <span className="font-mono text-xs text-muted-foreground">
          {window.startsAt <= props.now ? m.maintenance_active() : m.maintenance_scheduled()}
        </span>
      </div>
      <p className="font-mono text-xs text-muted-foreground">
        {formatDateTimeRange(window.startsAt, window.endsAt)} · {formatList(window.monitors)}
      </p>
      {window.description !== "" && (
        <p className="pt-1 text-sm whitespace-pre-line text-muted-foreground">
          {window.description}
        </p>
      )}
    </section>
  );
}

/** Incidents resolved in the last 30 days, newest first. */
function PastIncidents({ incidents }: { readonly incidents: ReadonlyArray<StatusIncident> }) {
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.status_page_past_incidents()}</SectionTitle>
        <SectionHint>{m.status_page_days_ago({ count: STATUS_PAGE_DAYS })}</SectionHint>
      </SectionHeader>
      {incidents.length === 0 ? (
        <EmptyRow>
          <EmptyRowHint>{m.status_page_no_past_incidents()}</EmptyRowHint>
        </EmptyRow>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {incidents.map((incident) => (
            <li key={incident.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                {formatDate(incident.startedAt)}
              </span>
              <IncidentDot incident={incident} />
              <span className="min-w-0 truncate font-medium">{incident.title}</span>
              {incident.postmortemUrl !== null && (
                <a
                  href={incident.postmortemUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  {m.incident_postmortem()}
                </a>
              )}
              {incident.resolvedAt !== null && (
                <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                  {m.status_page_resolved_after({
                    duration: formatDuration(incident.resolvedAt - incident.startedAt),
                  })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

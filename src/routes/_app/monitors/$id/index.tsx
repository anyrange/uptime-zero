// A monitor's overview tab: uptime over three windows and the latest checks; for an HTTP or TCP
// monitor latency percentiles and response times, and when it watches expiry its domain's and
// certificate's; for a heartbeat its ping URL and when pings are due.
import { useAtomValue } from "@effect/atom-react";
import { WarningIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";

import { CheckBars } from "#/components/check-bars.tsx";
import { HeartbeatPing } from "#/components/heartbeat-ping.tsx";
import { LatencyChart } from "#/components/latency-chart.tsx";
import { ResultView } from "#/components/result-view.tsx";
import {
  EmptyRow,
  EmptyRowHint,
  Section,
  SectionHeader,
  SectionHint,
  SectionTitle,
} from "#/components/section.tsx";
import { Stat, StatLabel, StatStrip, StatValue } from "#/components/stat-strip.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import type {
  Check,
  ExpiryCheck,
  HeartbeatState,
  Monitor,
  MonitorDetail,
  ProbeConfig,
} from "#/contracts/monitors.ts";
import { expiryStanding } from "#/lib/expiry.ts";
import type { ExpiryStanding } from "#/lib/expiry.ts";
import {
  formatDate,
  formatDuration,
  formatLatency,
  formatPercent,
  formatRelative,
} from "#/lib/format.ts";
import { monitorAtom } from "#/lib/rpc.ts";
import { latencyPercentile } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

/** The API returns up to 100 checks: the latency chart has room for all of them. */
const CHART_CHECKS = 100;
/** The latest checks shown as status bars. */
const BAR_CHECKS = 50;

export const Route = createFileRoute("/_app/monitors/$id/")({
  staticData: { crumb: () => m.monitor_tab_overview() },
  component: MonitorOverview,
});

function MonitorOverview() {
  const { id } = Route.useParams();
  const result = useAtomValue(monitorAtom(id));
  return <ResultView result={result}>{(detail) => <Overview detail={detail} />}</ResultView>;
}

const percent = (uptime: number | null) => (uptime === null ? "–" : formatPercent(uptime));
const latency = (ms: number | null) => (ms === null ? "–" : formatLatency(ms));

function Overview({ detail }: { readonly detail: MonitorDetail }) {
  const { monitor } = detail;
  const now = Date.now();
  // The API sends the newest first; charts read left to right, oldest first.
  const checks = [...detail.checks].reverse();

  return (
    <>
      {monitor.status === "down" && monitor.lastError !== null && !monitor.paused && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2.5 text-sm">
          <WarningIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span className="font-mono break-all">{monitor.lastError}</span>
        </div>
      )}

      {monitor.config.type === "heartbeat" && (
        <HeartbeatPing
          monitorId={monitor.id}
          token={monitor.config.pingToken}
          intervalMinutes={monitor.intervalMinutes}
        />
      )}

      <StatStrip>
        <Stat>
          <StatLabel>{m.monitor_uptime_today()}</StatLabel>
          <StatValue>{percent(detail.uptimeToday)}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>{m.monitor_uptime_7d()}</StatLabel>
          <StatValue>{percent(detail.uptime7d)}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>{m.monitor_uptime_30d()}</StatLabel>
          <StatValue>{percent(detail.uptime30d)}</StatValue>
        </Stat>
        {monitor.config.type === "heartbeat" ? (
          <PingTimes monitor={monitor} heartbeat={monitor.config} now={now} />
        ) : (
          <Stat>
            <StatLabel>{m.monitor_last_check()}</StatLabel>
            <StatValue>
              {monitor.lastCheckedAt === null
                ? m.monitor_never_checked()
                : formatRelative(monitor.lastCheckedAt, now)}
            </StatValue>
          </Stat>
        )}
        {detail.expiry.map((check) => (
          <Stat key={check.kind}>
            <StatLabel>
              {check.kind === "certificate" ? m.expiry_stat_certificate() : m.expiry_stat_domain()}
            </StatLabel>
            <StatValue>{daysLabel(expiryStanding(check, now))}</StatValue>
          </Stat>
        ))}
      </StatStrip>

      {monitor.config.type !== "heartbeat" && <Latency config={monitor.config} checks={checks} />}

      {monitor.config.type !== "heartbeat" && monitor.config.checkExpiry && (
        <Expiry checks={detail.expiry} now={now} />
      )}

      <Section>
        <SectionHeader>
          <SectionTitle>
            {monitor.config.type === "heartbeat" ? m.heartbeat_recent_pings() : m.monitor_checks()}
          </SectionTitle>
          <SectionHint>
            {m.checks_recent_label({ count: Math.min(checks.length, BAR_CHECKS) })}
          </SectionHint>
        </SectionHeader>
        {checks.length === 0 ? (
          <NeverChecked monitor={monitor} />
        ) : (
          <CheckBars checks={checks.slice(-BAR_CHECKS)} slots={BAR_CHECKS} className="h-10" />
        )}
      </Section>
    </>
  );
}

function PingTimes(props: {
  readonly monitor: Monitor;
  readonly heartbeat: HeartbeatState;
  readonly now: number;
}) {
  const { monitor, heartbeat, now } = props;
  return (
    <>
      <Stat>
        <StatLabel>{m.heartbeat_last_ping()}</StatLabel>
        <StatValue>
          {heartbeat.lastPingAt === null
            ? m.heartbeat_never_pinged()
            : formatRelative(heartbeat.lastPingAt, now)}
        </StatValue>
      </Stat>
      <Stat>
        <StatLabel>{m.heartbeat_next_due()}</StatLabel>
        <StatValue>
          {monitor.paused
            ? "–"
            : monitor.status === "down"
              ? m.heartbeat_overdue()
              : formatRelative(heartbeat.dueAt, now)}
        </StatValue>
      </Stat>
    </>
  );
}

function Latency(props: { readonly config: ProbeConfig; readonly checks: ReadonlyArray<Check> }) {
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.monitor_latency()}</SectionTitle>
        <SectionHint>
          {props.config.degradedAboveMs === null
            ? m.monitor_latency_hint({ count: props.checks.length })
            : m.monitor_latency_hint_degraded({
                count: props.checks.length,
                latency: formatLatency(props.config.degradedAboveMs),
              })}
        </SectionHint>
      </SectionHeader>
      <StatStrip>
        <Stat>
          <StatLabel>P50</StatLabel>
          <StatValue>{latency(latencyPercentile(props.checks, 50))}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>P90</StatLabel>
          <StatValue>{latency(latencyPercentile(props.checks, 90))}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>P95</StatLabel>
          <StatValue>{latency(latencyPercentile(props.checks, 95))}</StatValue>
        </Stat>
        <Stat>
          <StatLabel>P99</StatLabel>
          <StatValue>{latency(latencyPercentile(props.checks, 99))}</StatValue>
        </Stat>
      </StatStrip>
      {props.checks.length > 0 && (
        <LatencyChart
          checks={props.checks}
          slots={CHART_CHECKS}
          degradedAboveMs={props.config.degradedAboveMs}
        />
      )}
    </Section>
  );
}

/** Days left, "Expired", or a dash while it is unread. */
const daysLabel = (standing: ExpiryStanding) => {
  if (standing.state !== "read") {
    return "–";
  }
  return standing.tone === "expired"
    ? m.expiry_expired()
    : m.expiry_days_left({ count: standing.daysLeft });
};

const TONE_CLASS = {
  ok: "",
  soon: "border-warning/20 bg-warning/10 text-warning",
  expired: "border-destructive/20 bg-destructive/10 text-destructive",
} as const;

function Expiry(props: { readonly checks: ReadonlyArray<ExpiryCheck>; readonly now: number }) {
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.expiry_title()}</SectionTitle>
        <SectionHint>{m.expiry_hint()}</SectionHint>
      </SectionHeader>
      {props.checks.length === 0 ? (
        <EmptyRow>
          <EmptyRowHint>{m.expiry_none()}</EmptyRowHint>
        </EmptyRow>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {props.checks.map((check) => (
            <ExpiryRow key={check.kind} check={check} now={props.now} />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{m.expiry_alerts()}</p>
    </Section>
  );
}

function ExpiryRow({ check, now }: { readonly check: ExpiryCheck; readonly now: number }) {
  const standing = expiryStanding(check, now);
  // What was read: the domain and registrar, or the certificate's host and issuer.
  const source = [
    check.kind === "domain" ? m.expiry_via_rdap({ domain: check.target }) : check.target,
    ...(standing.state === "read" && check.detail !== null ? [check.detail] : []),
  ].join(" · ");
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 text-sm">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">
          {check.kind === "certificate" ? m.expiry_certificate() : m.expiry_domain()}
        </span>
        <span className="truncate font-mono text-xs text-muted-foreground">{source}</span>
        <span className="font-mono text-xs text-muted-foreground">
          {standing.state === "unchecked"
            ? m.expiry_not_checked()
            : standing.state === "failed"
              ? m.expiry_failed({ reason: standing.reason })
              : m.expiry_read({
                  date: formatDate(standing.expiresAt),
                  time: formatRelative(check.checkedAt ?? now, now),
                })}
        </span>
      </div>
      {standing.state === "read" && (
        <Badge variant="outline" className={cn("ml-auto font-mono", TONE_CLASS[standing.tone])}>
          {daysLabel(standing)}
        </Badge>
      )}
    </li>
  );
}

function NeverChecked({ monitor }: { readonly monitor: Monitor }) {
  return monitor.config.type === "heartbeat" ? (
    <EmptyRow>
      {m.heartbeat_never_pinged()}
      <EmptyRowHint>
        {m.heartbeat_never_pinged_description({
          interval: formatDuration(
            (monitor.intervalMinutes + monitor.config.graceMinutes) * 60_000,
          ),
        })}
      </EmptyRowHint>
    </EmptyRow>
  ) : (
    <EmptyRow>
      {m.monitor_never_checked()}
      <EmptyRowHint>{m.monitor_never_checked_description()}</EmptyRowHint>
    </EmptyRow>
  );
}

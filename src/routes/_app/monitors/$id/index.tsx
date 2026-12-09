// A monitor's overview tab: uptime over three windows, latency percentiles, the latest checks
// and their response times.
import { useAtomValue } from "@effect/atom-react";
import { WarningIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";

import { CheckBars } from "#/components/check-bars.tsx";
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
import type { MonitorDetail } from "#/contracts/monitors.ts";
import { formatLatency, formatPercent, formatRelative } from "#/lib/format.ts";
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
        <Stat>
          <StatLabel>{m.monitor_last_check()}</StatLabel>
          <StatValue>
            {monitor.lastCheckedAt === null
              ? m.monitor_never_checked()
              : formatRelative(monitor.lastCheckedAt, now)}
          </StatValue>
        </Stat>
      </StatStrip>

      <Section>
        <SectionHeader>
          <SectionTitle>{m.monitor_latency()}</SectionTitle>
          <SectionHint>
            {monitor.degradedAboveMs === null
              ? m.monitor_latency_hint({ count: checks.length })
              : m.monitor_latency_hint_degraded({
                  count: checks.length,
                  latency: formatLatency(monitor.degradedAboveMs),
                })}
          </SectionHint>
        </SectionHeader>
        <StatStrip>
          <Stat>
            <StatLabel>P50</StatLabel>
            <StatValue>{latency(latencyPercentile(checks, 50))}</StatValue>
          </Stat>
          <Stat>
            <StatLabel>P90</StatLabel>
            <StatValue>{latency(latencyPercentile(checks, 90))}</StatValue>
          </Stat>
          <Stat>
            <StatLabel>P95</StatLabel>
            <StatValue>{latency(latencyPercentile(checks, 95))}</StatValue>
          </Stat>
          <Stat>
            <StatLabel>P99</StatLabel>
            <StatValue>{latency(latencyPercentile(checks, 99))}</StatValue>
          </Stat>
        </StatStrip>
        {checks.length > 0 && (
          <LatencyChart
            checks={checks}
            slots={CHART_CHECKS}
            degradedAboveMs={monitor.degradedAboveMs}
          />
        )}
      </Section>

      <Section>
        <SectionHeader>
          <SectionTitle>{m.monitor_checks()}</SectionTitle>
          <SectionHint>
            {m.checks_recent_label({ count: Math.min(checks.length, BAR_CHECKS) })}
          </SectionHint>
        </SectionHeader>
        {checks.length === 0 ? (
          <EmptyRow>
            {m.monitor_never_checked()}
            <EmptyRowHint>{m.monitor_never_checked_description()}</EmptyRowHint>
          </EmptyRow>
        ) : (
          <CheckBars checks={checks.slice(-BAR_CHECKS)} slots={BAR_CHECKS} className="h-10" />
        )}
      </Section>
    </>
  );
}

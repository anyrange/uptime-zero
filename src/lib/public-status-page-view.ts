import type {
  StatusBarData,
  StatusReport,
  StatusType,
} from "@/components/blocks/status.types";
import type { PublicStatusPage } from "@/lib/api/status-pages";
import type { MonitorKind } from "@/lib/schemas/monitors";

import { formatUptimePercent } from "@/lib/formatters";
import { monitorStatusToBlockStatus } from "@/lib/status-blocks";
import { m } from "@/paraglide/messages.js";

export interface PublicStatusPageMonitorView {
  id: string;
  name: string;
  kind: MonitorKind;
  status: Exclude<StatusType, "empty">;
  meta: string;
  uptime: string;
  history: Array<StatusBarData>;
}

export interface PublicStatusPageMonitorGroup {
  title: string;
  status: Exclude<StatusType, "empty">;
  monitors: Array<PublicStatusPageMonitorView>;
}

export interface PublicStatusPageIncidentView {
  id: string;
  title: string;
  body: string | null;
  badge: string;
  status: Exclude<StatusType, "empty">;
  openedAt: Date;
  closedAt: Date | null;
  monitorName: string;
  updates: StatusReport["updates"];
}

export interface PublicStatusPageUptimeWindow {
  label: string;
  uptime: string;
}

export interface PublicStatusPageViewModel {
  title: string;
  description: string | null;
  overallStatus: Exclude<StatusType, "empty">;
  showHistory: boolean;
  updatedAt: Date;
  uptimeWindows: Array<PublicStatusPageUptimeWindow>;
  monitors: Array<PublicStatusPageMonitorView>;
  monitorGroups: Array<PublicStatusPageMonitorGroup>;
  incidents: Array<PublicStatusPageIncidentView>;
  statusReports: Array<StatusReport>;
}

export function buildPublicStatusPageView(
  data: PublicStatusPage,
): PublicStatusPageViewModel {
  const historyDays = Number.isFinite(data.historyDays)
    ? Math.max(1, data.historyDays)
    : 30;

  const monitorMap = new Map(
    data.monitors.map((monitor) => [monitor.id, monitor]),
  );

  const monitors = data.monitors.map((monitor) => {
    const counts = data.uptime.find((row) => row.monitorId === monitor.id);

    return {
      id: monitor.id,
      name: monitor.name,
      kind: monitor.kind,
      status: monitorStatusToBlockStatus(monitor.lastStatus),
      meta: !data.page.showTarget
        ? ""
        : monitor.kind === "push"
          ? m.status_page_push_monitor_meta()
          : (monitor.target ?? ""),
      uptime: counts?.total
        ? m.monitor_uptime_percent({
            percent: formatUptimePercent((counts.up / counts.total) * 100),
          })
        : m.common_no_data(),
      history: buildPublicHistory(
        data.history.filter((row) => row.monitorId === monitor.id),
        historyDays,
      ),
    };
  });

  return {
    title: data.page.title,
    description: data.page.description,
    overallStatus: monitorStatusToBlockStatus(data.status),
    showHistory: data.page.showHistory,
    updatedAt: latestUpdatedAt(data),
    uptimeWindows: buildPublicUptimeWindows(data.uptime),
    monitors,
    monitorGroups: groupPublicMonitors(monitors),
    incidents: data.incidents.map((incident) => ({
      id: incident.id,
      title: incident.title,
      body: incident.body,
      badge:
        incident.status === "open" ? m.incident_open() : m.common_resolved(),
      status: incident.status === "open" ? "error" : "success",
      openedAt: new Date(incident.openedAt),
      closedAt: incident.closedAt ? new Date(incident.closedAt) : null,
      monitorName:
        monitorMap.get(incident.monitorId)?.name ||
        m.status_block_monitor_fallback(),
      updates: toIncidentUpdates(incident),
    })),
    statusReports: data.incidents.map((incident, index) => ({
      id: index + 1,
      title: incident.title,
      affected: [
        monitorMap.get(incident.monitorId)?.name ||
          m.status_block_monitor_fallback(),
      ],
      updates: toIncidentUpdates(incident),
    })),
  };
}

function buildPublicUptimeWindows(
  rows: PublicStatusPage["uptime"],
): Array<PublicStatusPageUptimeWindow> {
  const windows = [
    {
      label: m.status_page_uptime_last_24_hours(),
      total: "dayTotal",
      up: "dayUp",
    },
    {
      label: m.status_page_uptime_last_7_days(),
      total: "weekTotal",
      up: "weekUp",
    },
    {
      label: m.status_page_uptime_last_30_days(),
      total: "monthTotal",
      up: "monthUp",
    },
    { label: m.status_page_uptime_last_90_days(), total: "total", up: "up" },
  ] as const;

  return windows.map((window) => {
    const total = rows.reduce((sum, row) => sum + row[window.total], 0);
    const up = rows.reduce((sum, row) => sum + row[window.up], 0);

    return {
      label: window.label,
      uptime: total ? `${formatUptimePercent((up / total) * 100)}%` : "-",
    };
  });
}

function buildPublicHistory(
  rows: PublicStatusPage["history"],
  days: number,
): Array<StatusBarData> {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const byDay = new Map(rows.map((row) => [row.day, row]));

  return Array.from({ length: days }, (_, index) => {
    const day = new Date(
      today.getTime() - (days - index - 1) * 86_400_000,
    ).toISOString();

    const row = byDay.get(day.slice(0, 10));
    const total = row ? row.up + row.down + row.unknown : 0;

    const counts = [
      { status: "success" as const, value: row?.up ?? 0 },
      { status: "error" as const, value: row?.down ?? 0 },
      { status: "degraded" as const, value: row?.unknown ?? 0 },
    ];

    return {
      day,
      bar: total
        ? counts.flatMap((item) =>
            item.value > 0
              ? [{ status: item.status, height: (item.value / total) * 100 }]
              : [],
          )
        : [{ status: "empty", height: 100 }],
      card: total
        ? counts.flatMap((item) =>
            item.value > 0
              ? [
                  {
                    status: item.status,
                    value: `${formatUptimePercent((item.value / total) * 100)}%`,
                  },
                ]
              : [],
          )
        : [],
      events: [],
    };
  });
}

function groupPublicMonitors(
  monitors: Array<PublicStatusPageMonitorView>,
): Array<PublicStatusPageMonitorGroup> {
  const labels = {
    http: m.status_block_http_monitors(),
    dns: m.status_block_dns_monitors(),
    push: m.status_block_push_monitors(),
  } satisfies Record<MonitorKind, string>;

  const grouped = new Map<MonitorKind, Array<PublicStatusPageMonitorView>>();

  for (const monitor of monitors) {
    const bucket = monitor.kind;
    grouped.set(bucket, [...(grouped.get(bucket) ?? []), monitor]);
  }

  return Array.from(grouped.entries()).map(([bucket, items]) => ({
    title: labels[bucket] ?? m.monitor_monitors(),
    status: aggregateBlockStatus(items.map((item) => item.status)),
    monitors: items,
  }));
}

function aggregateBlockStatus(
  statuses: Array<Exclude<StatusType, "empty">>,
): Exclude<StatusType, "empty"> {
  if (statuses.includes("error")) {
    return "error";
  }

  if (statuses.includes("degraded")) {
    return "degraded";
  }

  if (statuses.includes("info")) {
    return "info";
  }

  return "success";
}

function toIncidentUpdates(
  incident: PublicStatusPage["incidents"][number],
): StatusReport["updates"] {
  const updates: StatusReport["updates"] = [
    {
      date: new Date(incident.openedAt),
      message: incident.body ?? m.status_block_incident_opened_message(),
      status: "investigating",
    },
  ];

  if (incident.closedAt) {
    updates.unshift({
      date: new Date(incident.closedAt),
      message: m.status_block_incident_resolved_message(),
      status: "resolved",
    });
  }

  return updates;
}

function latestUpdatedAt(data: PublicStatusPage) {
  const timestamps = [
    data.page.updatedAt,
    ...data.monitors.map((monitor) => monitor.updatedAt),
    ...data.incidents.map((incident) => incident.openedAt),
  ].flatMap((value) => {
    const timestamp = new Date(value).getTime();

    return Number.isFinite(timestamp) ? [timestamp] : [];
  });

  return new Date(Math.max(...timestamps));
}

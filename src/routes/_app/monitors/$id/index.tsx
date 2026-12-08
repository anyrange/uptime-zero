// One monitor: its state, uptime over three windows, recent checks and incidents.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { PauseIcon, PencilSimpleIcon, PlayIcon, TrashIcon } from "@phosphor-icons/react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CheckBars } from "#/components/check-bars.tsx";
import { IncidentTable } from "#/components/incident-table.tsx";
import { displayStatus, StatusBadge } from "#/components/monitor-status.tsx";
import { Page, PageActions, PageDescription, PageHeader, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "#/components/ui/alert-dialog.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
import type { Monitor, MonitorDetail } from "#/contracts/monitors.ts";
import { formatLatency, formatPercent, formatRelative } from "#/lib/format.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { Api, monitorAtom, monitorKeys } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id/")({
  component: MonitorPage,
});

function MonitorPage() {
  const { id } = Route.useParams();
  // `monitorAtom` builds a fresh atom per call; keep one per id so it is not refetched each render.
  const atom = useMemo(() => monitorAtom(id), [id]);
  const result = useAtomValue(atom);
  useRefreshEvery(atom);

  return (
    <Page>
      <ResultView result={result}>{(detail) => <MonitorDetailView detail={detail} />}</ResultView>
    </Page>
  );
}

function MonitorDetailView({ detail }: { readonly detail: MonitorDetail }) {
  const { monitor } = detail;
  // Captured once per render so every relative time on screen agrees.
  const now = Date.now();
  return (
    <>
      <PageHeader>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-3">
            <PageTitle>{monitor.name}</PageTitle>
            <StatusBadge status={displayStatus(monitor)} />
          </div>
          <PageDescription>
            {monitor.method} {monitor.url}
          </PageDescription>
        </div>
        <PageActions>
          <PauseButton monitor={monitor} />
          <Button
            variant="outline"
            render={<Link to="/monitors/$id/edit" params={{ id: monitor.id }} />}
          >
            <PencilSimpleIcon />
            {m.edit()}
          </Button>
          <DeleteButton monitor={monitor} />
        </PageActions>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-4">
        <UptimeCard label={m.monitor_uptime_24h()} uptime={detail.uptime24h} />
        <UptimeCard label={m.monitor_uptime_7d()} uptime={detail.uptime7d} />
        <UptimeCard label={m.monitor_uptime_30d()} uptime={detail.uptime30d} />
        <Card size="sm">
          <CardHeader>
            <CardDescription>{m.monitor_last_check()}</CardDescription>
            <CardTitle className="text-xl tabular-nums">
              {monitor.lastLatencyMs === null ? "–" : formatLatency(monitor.lastLatencyMs)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {monitor.lastCheckedAt === null
              ? m.monitor_never_checked()
              : formatRelative(monitor.lastCheckedAt, now)}
          </CardContent>
        </Card>
      </div>

      {monitor.status === "down" && monitor.lastError !== null && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {monitor.lastError}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">{m.monitor_checks()}</h2>
        {detail.checks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.monitor_never_checked()}</p>
        ) : (
          <CheckBars checks={detail.checks} />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">{m.nav_incidents()}</h2>
        {detail.incidents.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.incidents_empty_description()}</p>
        ) : (
          <IncidentTable incidents={detail.incidents} showMonitor={false} />
        )}
      </section>
    </>
  );
}

function UptimeCard(props: { readonly label: string; readonly uptime: number | null }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{props.label}</CardDescription>
        <CardTitle className="text-xl tabular-nums">
          {props.uptime === null ? "–" : formatPercent(props.uptime)}
        </CardTitle>
      </CardHeader>
    </Card>
  );
}

function PauseButton({ monitor }: { readonly monitor: Monitor }) {
  const setPaused = useAtomSet(Api.mutation("setMonitorPaused"), { mode: "promiseExit" });
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        const exit = await setPaused({
          payload: { id: monitor.id, paused: !monitor.paused },
          reactivityKeys: monitorKeys,
        });
        setPending(false);
        if (Exit.isFailure(exit)) toast.error(m.action_failed());
      }}
    >
      {monitor.paused ? <PlayIcon /> : <PauseIcon />}
      {monitor.paused ? m.monitor_resume() : m.monitor_pause()}
    </Button>
  );
}

function DeleteButton({ monitor }: { readonly monitor: Monitor }) {
  const navigate = useNavigate();
  const remove = useAtomSet(Api.mutation("deleteMonitor"), { mode: "promiseExit" });
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <TrashIcon />
        {m.delete()}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{m.monitor_delete_title({ name: monitor.name })}</AlertDialogTitle>
          <AlertDialogDescription>{m.monitor_delete_description()}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={async () => {
              const exit = await remove({
                payload: { id: monitor.id },
                reactivityKeys: monitorKeys,
              });
              if (Exit.isFailure(exit)) {
                toast.error(m.action_failed());
                return;
              }
              await navigate({ to: "/" });
            }}
          >
            {m.delete()}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

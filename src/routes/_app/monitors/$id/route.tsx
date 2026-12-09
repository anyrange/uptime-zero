// One monitor: its name, state and what it watches, pause or resume, and tabs for its overview,
// checks (a heartbeat's pings), outages and settings. Every tab reads the same `monitorAtom(id)` (one fetch, refreshed here).
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { MegaphoneIcon, PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { createFileRoute, Link, Outlet, useParams } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useState } from "react";
import { toast } from "sonner";

import { StatusBadge } from "#/components/monitor-status.tsx";
import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Button } from "#/components/ui/button.tsx";
import type { Monitor } from "#/contracts/monitors.ts";
import { monitorSummary } from "#/lib/monitor-target.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { Api, monitorAtom, monitorKeys, preload } from "#/lib/rpc.ts";
import { displayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id")({
  staticData: { crumb: MonitorCrumb },
  loader: ({ params }) => preload(monitorAtom(params.id)),
  component: MonitorLayout,
});

function MonitorCrumb(): string {
  const { id } = useParams({ from: "/_app/monitors/$id" });
  const result = useAtomValue(monitorAtom(id));
  return AsyncResult.isSuccess(result) ? result.value.monitor.name : "…";
}

const tabClass =
  "-mb-px border-b-2 border-transparent px-2 py-2.5 font-mono text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:border-foreground data-[status=active]:text-foreground";

function MonitorLayout() {
  const { id } = Route.useParams();
  const atom = monitorAtom(id);
  const result = useAtomValue(atom);
  useRefreshEvery(atom);

  return (
    <Page>
      <ResultView result={result}>
        {({ monitor }) => (
          <>
            <PageHeader>
              <PageHeading>
                <div className="flex items-center gap-3">
                  <PageTitle>{monitor.name}</PageTitle>
                  <StatusBadge status={displayStatus(monitor)} />
                </div>
                <PageDescription>{monitorSummary(monitor)}</PageDescription>
              </PageHeading>
              <PageActions>
                {monitor.status === "down" && !monitor.paused && (
                  // Tell status page visitors about the outage, with this monitor picked.
                  <Button
                    variant="outline"
                    nativeButton={false}
                    render={<Link to="/incidents/new" search={{ monitor: monitor.id }} />}
                  >
                    <MegaphoneIcon />
                    {m.incident_declare()}
                  </Button>
                )}
                <PauseButton monitor={monitor} />
              </PageActions>
            </PageHeader>
            <div className="flex flex-col gap-8">
              <nav className="-mt-2 flex gap-2 overflow-x-auto border-b">
                <Link
                  to="/monitors/$id"
                  params={{ id }}
                  activeOptions={{ exact: true }}
                  className={tabClass}
                >
                  {m.monitor_tab_overview()}
                </Link>
                <Link to="/monitors/$id/checks" params={{ id }} className={tabClass}>
                  {monitor.config.type === "heartbeat"
                    ? m.monitor_tab_pings()
                    : m.monitor_tab_checks()}
                </Link>
                <Link to="/monitors/$id/outages" params={{ id }} className={tabClass}>
                  {m.monitor_tab_outages()}
                </Link>
                <Link to="/monitors/$id/settings" params={{ id }} className={tabClass}>
                  {m.monitor_tab_settings()}
                </Link>
              </nav>
              <Outlet />
            </div>
          </>
        )}
      </ResultView>
    </Page>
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
        if (Exit.isFailure(exit)) {
          toast.error(m.action_failed());
        }
      }}
    >
      {monitor.paused ? <PlayIcon /> : <PauseIcon />}
      {monitor.paused ? m.monitor_resume() : m.monitor_pause()}
    </Button>
  );
}

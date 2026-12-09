// An incident: post updates to its timeline, see what it affects and where it shows, edit or
// delete it.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { MagnifyingGlassIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { toast } from "sonner";

import { impactLabel, IncidentStateBadge } from "#/components/incident-status.tsx";
import { IncidentTimeline } from "#/components/incident-timeline.tsx";
import { IncidentUpdateForm } from "#/components/incident-update-form.tsx";
import { StatusDot } from "#/components/monitor-status.tsx";
import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import {
  EmptyRow,
  EmptyRowHint,
  Section,
  SectionCount,
  SectionHeader,
  SectionTitle,
} from "#/components/section.tsx";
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import type { Incident } from "#/contracts/incidents.ts";
import { formatDateTime } from "#/lib/format.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import {
  Api,
  failureTag,
  incidentAtom,
  incidentKeys,
  monitorsAtom,
  statusPagesAtom,
} from "#/lib/rpc.ts";
import { statusPagePath } from "#/lib/status-pages.ts";
import { displayStatus } from "#/lib/stats.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/incidents/$id/")({
  component: IncidentScreen,
});

function IncidentScreen() {
  const { id } = Route.useParams();
  const atom = incidentAtom(id);
  const result = useAtomValue(atom);
  useRefreshEvery(atom);

  return (
    <Page>
      {failureTag(result) === "IncidentNotFound" ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MagnifyingGlassIcon />
            </EmptyMedia>
            <EmptyTitle>{m.incident_missing_title()}</EmptyTitle>
            <EmptyDescription>{m.incident_missing_description()}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ResultView result={result}>
          {(incident) => <IncidentDetail incident={incident} />}
        </ResultView>
      )}
    </Page>
  );
}

function IncidentDetail({ incident }: { readonly incident: Incident }) {
  const post = useAtomSet(Api.mutation("postIncidentUpdate"), { mode: "promiseExit" });
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => [])
    .map((summary) => summary.monitor)
    .filter((monitor) => incident.monitorIds.includes(monitor.id));
  // Shown on every enabled page that lists one of its monitors.
  const pages = AsyncResult.getOrElse(useAtomValue(statusPagesAtom), () => []).filter(
    (page) => page.enabled && page.monitorIds.some((id) => incident.monitorIds.includes(id)),
  );

  return (
    <>
      <PageHeader>
        <PageHeading>
          <div className="flex items-center gap-3">
            <PageTitle>{incident.title}</PageTitle>
            <IncidentStateBadge incident={incident} />
          </div>
          <PageDescription>
            {m.incident_summary({
              impact: impactLabel(incident.impact),
              time: formatDateTime(incident.startedAt),
            })}
          </PageDescription>
        </PageHeading>
        <PageActions>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/incidents/$id/edit" params={{ id: incident.id }} />}
          >
            <PencilSimpleIcon />
            {m.incident_edit()}
          </Button>
          <DeleteIncident incident={incident} />
        </PageActions>
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex flex-col gap-8">
          <IncidentUpdateForm
            // A fresh form after each post, preset to the state after the new one.
            key={`${incident.state}-${incident.updates.length}`}
            current={incident.state}
            onSubmit={async (update) => {
              const exit = await post({
                payload: { id: incident.id, ...update },
                reactivityKeys: incidentKeys,
              });
              return Exit.isSuccess(exit);
            }}
          />
          <Section>
            <SectionHeader>
              <SectionTitle>{m.incident_updates()}</SectionTitle>
              <SectionCount>{incident.updates.length}</SectionCount>
            </SectionHeader>
            <IncidentTimeline updates={incident.updates} />
          </Section>
        </div>

        <aside className="flex flex-col gap-8">
          <Section>
            <SectionHeader>
              <SectionTitle>{m.incident_monitors()}</SectionTitle>
            </SectionHeader>
            {monitors.length === 0 ? (
              <EmptyRow>
                <EmptyRowHint>{m.incident_no_monitors()}</EmptyRowHint>
              </EmptyRow>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {monitors.map((monitor) => (
                  <li key={monitor.id}>
                    <Link
                      to="/monitors/$id"
                      params={{ id: monitor.id }}
                      className="flex items-center gap-2 hover:underline"
                    >
                      <StatusDot status={displayStatus(monitor)} className="size-2" />
                      <span className="truncate">{monitor.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section>
            <SectionHeader>
              <SectionTitle>{m.incident_shown_on()}</SectionTitle>
            </SectionHeader>
            {pages.length === 0 ? (
              <EmptyRow>
                <EmptyRowHint>{m.incident_not_shown()}</EmptyRowHint>
              </EmptyRow>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {pages.map((page) => (
                  <li key={page.id} className="flex min-w-0 flex-col">
                    <span className="truncate">{page.name}</span>
                    <a
                      href={statusPagePath(page.slug)}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate font-mono text-xs text-muted-foreground hover:underline"
                    >
                      {statusPagePath(page.slug)}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {incident.postmortemUrl !== null && (
            <Section>
              <SectionHeader>
                <SectionTitle>{m.incident_postmortem()}</SectionTitle>
              </SectionHeader>
              <a
                href={incident.postmortemUrl}
                target="_blank"
                rel="noreferrer"
                className="truncate font-mono text-sm text-muted-foreground hover:underline"
              >
                {incident.postmortemUrl}
              </a>
            </Section>
          )}
        </aside>
      </div>
    </>
  );
}

function DeleteIncident({ incident }: { readonly incident: Incident }) {
  const navigate = useNavigate();
  const remove = useAtomSet(Api.mutation("deleteIncident"), { mode: "promiseExit" });
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="outline" />}>{m.delete()}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{m.incident_delete_title({ title: incident.title })}</AlertDialogTitle>
          <AlertDialogDescription>{m.incident_delete_description()}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={async () => {
              const exit = await remove({
                payload: { id: incident.id },
                reactivityKeys: incidentKeys,
              });
              if (Exit.isFailure(exit)) {
                toast.error(m.action_failed());
                return;
              }
              await navigate({ to: "/incidents" });
            }}
          >
            {m.delete()}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

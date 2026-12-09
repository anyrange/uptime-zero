// One maintenance window: edit or delete it. It reads from the list of windows, so it renders at
// once after the list.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { toast } from "sonner";

import { MaintenanceForm } from "#/components/maintenance-form.tsx";
import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import type { MaintenanceWindow } from "#/contracts/maintenance.ts";
import { scheduleLabel } from "#/lib/maintenance.ts";
import { Api, maintenanceAtom, maintenanceKeys, monitorsAtom, preload } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/maintenance/$id")({
  staticData: { crumb: MaintenanceCrumb },
  loader: () => preload(maintenanceAtom),
  component: MaintenanceScreen,
});

function MaintenanceCrumb(): string {
  const { id } = useParams({ from: "/_app/maintenance/$id" });
  const windows = AsyncResult.getOrElse(useAtomValue(maintenanceAtom), () => []);
  return windows.find((window) => window.id === id)?.title ?? "…";
}

function MaintenanceScreen() {
  const { id } = Route.useParams();
  const result = useAtomValue(maintenanceAtom);

  return (
    <Page className="max-w-2xl">
      <ResultView result={result}>
        {(windows) => {
          const window = windows.find((candidate) => candidate.id === id);
          return window === undefined ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MagnifyingGlassIcon />
                </EmptyMedia>
                <EmptyTitle>{m.maintenance_missing_title()}</EmptyTitle>
                <EmptyDescription>{m.maintenance_missing_description()}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <MaintenanceEditor window={window} />
          );
        }}
      </ResultView>
    </Page>
  );
}

function MaintenanceEditor({ window }: { readonly window: MaintenanceWindow }) {
  const navigate = useNavigate();
  const update = useAtomSet(Api.mutation("updateMaintenance"), { mode: "promiseExit" });
  const remove = useAtomSet(Api.mutation("deleteMaintenance"), { mode: "promiseExit" });
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []).map(
    (summary) => summary.monitor,
  );
  const { id, title, description, schedule, monitorIds } = window;

  return (
    <>
      <PageHeader>
        <PageHeading>
          <PageTitle>{title}</PageTitle>
          <PageDescription>{scheduleLabel(schedule)}</PageDescription>
        </PageHeading>
      </PageHeader>
      <MaintenanceForm
        // A fresh form per window, so moving between windows never keeps the last one's values.
        key={id}
        initial={{ title, description, schedule, monitorIds }}
        monitors={monitors}
        submitLabel={m.save()}
        onSubmit={async (input) => {
          const exit = await update({
            payload: { id, ...input },
            reactivityKeys: maintenanceKeys,
          });
          if (Exit.isSuccess(exit)) {
            toast.success(m.maintenance_saved());
          }
          return Exit.isSuccess(exit);
        }}
      >
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="ghost" className="ml-auto" />}>
            {m.delete()}
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{m.maintenance_delete_title({ title })}</AlertDialogTitle>
              <AlertDialogDescription>{m.maintenance_delete_description()}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={async () => {
                  const exit = await remove({ payload: { id }, reactivityKeys: maintenanceKeys });
                  if (Exit.isFailure(exit)) {
                    toast.error(m.action_failed());
                    return;
                  }
                  await navigate({ to: "/maintenance" });
                }}
              >
                {m.delete()}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </MaintenanceForm>
    </>
  );
}

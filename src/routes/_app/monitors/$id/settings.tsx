// A monitor's settings: what it checks and how often, then deleting it.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import { toast } from "sonner";

import { MonitorForm } from "#/components/monitor-form.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Section, SectionHeader, SectionTitle } from "#/components/section.tsx";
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
import type { Monitor } from "#/contracts/monitors.ts";
import { Api, monitorAtom, monitorKeys } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id/settings")({
  staticData: { crumb: () => m.monitor_tab_settings() },
  component: MonitorSettings,
});

function MonitorSettings() {
  const { id } = Route.useParams();
  const result = useAtomValue(monitorAtom(id));
  const update = useAtomSet(Api.mutation("updateMonitor"), { mode: "promiseExit" });

  return (
    <ResultView result={result}>
      {({ monitor }) => (
        <div className="flex max-w-2xl flex-col gap-10">
          <MonitorForm
            initial={monitor}
            submitLabel={m.save()}
            onSubmit={async (input) => {
              const exit = await update({ payload: { id, ...input }, reactivityKeys: monitorKeys });
              if (Exit.isFailure(exit)) {
                return false;
              }
              toast.success(m.monitor_saved());
              return true;
            }}
          />
          <DangerZone monitor={monitor} />
        </div>
      )}
    </ResultView>
  );
}

function DangerZone({ monitor }: { readonly monitor: Monitor }) {
  const navigate = useNavigate();
  const remove = useAtomSet(Api.mutation("deleteMonitor"), { mode: "promiseExit" });
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.monitor_danger_zone()}</SectionTitle>
      </SectionHeader>
      <div className="overflow-hidden rounded-lg border">
        <div className="flex flex-col gap-1 p-4">
          <h3 className="text-sm font-medium">{m.monitor_delete()}</h3>
          <p className="font-mono text-sm text-muted-foreground">
            {m.monitor_delete_description()}
          </p>
        </div>
        <div className="flex justify-end border-t bg-card px-4 py-3">
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="destructive" />}>
              {m.delete()}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {m.monitor_delete_title({ name: monitor.name })}
                </AlertDialogTitle>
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
                    await navigate({ to: "/monitors" });
                  }}
                >
                  {m.delete()}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </Section>
  );
}

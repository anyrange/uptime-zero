import { useAtomSet } from "@effect/atom-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";

import { MonitorForm, newMonitor } from "#/components/monitor-form.tsx";
import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Api, monitorKeys } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/new")({
  head: () => ({ meta: [{ title: m.monitor_new() }] }),
  staticData: { crumb: () => m.monitor_new() },
  component: NewMonitor,
});

function NewMonitor() {
  const navigate = useNavigate();
  const create = useAtomSet(Api.mutation("createMonitor"), { mode: "promiseExit" });

  return (
    <Page className="max-w-2xl">
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.monitor_new()}</PageTitle>
          <PageDescription>{m.monitor_new_description()}</PageDescription>
        </PageHeading>
      </PageHeader>
      <MonitorForm
        initial={newMonitor}
        submitLabel={m.monitor_create()}
        onSubmit={async (input) => {
          const exit = await create({ payload: input, reactivityKeys: monitorKeys });
          if (Exit.isFailure(exit)) {
            return false;
          }
          await navigate({ to: "/monitors/$id", params: { id: exit.value.id } });
          return true;
        }}
      >
        <Button variant="ghost" nativeButton={false} render={<Link to="/monitors" />}>
          {m.cancel()}
        </Button>
      </MonitorForm>
    </Page>
  );
}

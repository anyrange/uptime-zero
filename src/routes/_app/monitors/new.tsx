import { useAtomSet } from "@effect/atom-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";

import { MonitorForm, newMonitor } from "#/components/monitor-form.tsx";
import { Page, PageHeader, PageTitle } from "#/components/page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Api, monitorKeys } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/new")({
  head: () => ({ meta: [{ title: m.monitor_new() }] }),
  component: NewMonitor,
});

function NewMonitor() {
  const navigate = useNavigate();
  const create = useAtomSet(Api.mutation("createMonitor"), { mode: "promiseExit" });

  return (
    <Page>
      <PageHeader>
        <PageTitle>{m.monitor_new()}</PageTitle>
      </PageHeader>
      <MonitorForm
        initial={newMonitor}
        submitLabel={m.monitor_create()}
        onSubmit={async (input) => {
          const exit = await create({ payload: input, reactivityKeys: monitorKeys });
          if (Exit.isFailure(exit)) return false;
          await navigate({ to: "/monitors/$id", params: { id: exit.value.id } });
          return true;
        }}
      >
        <Button variant="ghost" render={<Link to="/" />}>
          {m.cancel()}
        </Button>
      </MonitorForm>
    </Page>
  );
}

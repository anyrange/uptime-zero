import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useState } from "react";

import { MaintenanceForm } from "#/components/maintenance-form.tsx";
import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { Button } from "#/components/ui/button.tsx";
import { newMaintenance } from "#/lib/maintenance.ts";
import { Api, maintenanceKeys, monitorsAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/maintenance/new")({
  head: () => ({ meta: [{ title: m.maintenance_new() }] }),
  staticData: { crumb: () => m.maintenance_new() },
  component: NewMaintenance,
});

function NewMaintenance() {
  const navigate = useNavigate();
  const create = useAtomSet(Api.mutation("createMaintenance"), { mode: "promiseExit" });
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []).map(
    (summary) => summary.monitor,
  );
  const [initial] = useState(() => newMaintenance(Date.now()));

  return (
    <Page className="max-w-2xl">
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.maintenance_new()}</PageTitle>
          <PageDescription>{m.maintenance_new_description()}</PageDescription>
        </PageHeading>
      </PageHeader>
      <MaintenanceForm
        initial={initial}
        monitors={monitors}
        submitLabel={m.maintenance_create()}
        onSubmit={async (input) => {
          const exit = await create({ payload: input, reactivityKeys: maintenanceKeys });
          if (Exit.isFailure(exit)) {
            return false;
          }
          await navigate({ to: "/maintenance" });
          return true;
        }}
      >
        <Button variant="ghost" nativeButton={false} render={<Link to="/maintenance" />}>
          {m.cancel()}
        </Button>
      </MaintenanceForm>
    </Page>
  );
}

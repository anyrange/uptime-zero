import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import { useMemo } from "react";

import { MonitorForm } from "#/components/monitor-form.tsx";
import { Page, PageHeader, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Api, monitorAtom, monitorKeys } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors/$id/edit")({
  head: () => ({ meta: [{ title: m.monitor_edit() }] }),
  component: EditMonitor,
});

function EditMonitor() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const result = useAtomValue(useMemo(() => monitorAtom(id), [id]));
  const update = useAtomSet(Api.mutation("updateMonitor"), { mode: "promiseExit" });

  return (
    <Page>
      <PageHeader>
        <PageTitle>{m.monitor_edit()}</PageTitle>
      </PageHeader>
      <ResultView result={result}>
        {({ monitor }) => (
          <MonitorForm
            initial={monitor}
            submitLabel={m.save()}
            onSubmit={async (input) => {
              const exit = await update({ payload: { id, ...input }, reactivityKeys: monitorKeys });
              if (Exit.isFailure(exit)) return false;
              await navigate({ to: "/monitors/$id", params: { id } });
              return true;
            }}
          >
            <Button variant="ghost" render={<Link to="/monitors/$id" params={{ id }} />}>
              {m.cancel()}
            </Button>
          </MonitorForm>
        )}
      </ResultView>
    </Page>
  );
}

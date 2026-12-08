import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { Page, PageDescription, PageHeader, PageHeading, PageTitle } from "#/components/page.tsx";
import { StatusPageForm } from "#/components/status-page-form.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Api, monitorsAtom, statusPageKeys } from "#/lib/rpc.ts";
import { newStatusPage, saveResult } from "#/lib/status-pages.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/status-pages/new")({
  head: () => ({ meta: [{ title: m.status_page_new() }] }),
  staticData: { crumb: () => m.status_page_new() },
  component: NewStatusPage,
});

function NewStatusPage() {
  const navigate = useNavigate();
  const create = useAtomSet(Api.mutation("createStatusPage"), { mode: "promiseExit" });
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []).map(
    (summary) => summary.monitor,
  );

  return (
    <Page className="max-w-2xl">
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.status_page_new()}</PageTitle>
          <PageDescription>{m.status_page_new_description()}</PageDescription>
        </PageHeading>
      </PageHeader>
      <StatusPageForm
        initial={newStatusPage}
        monitors={monitors}
        submitLabel={m.status_page_create()}
        onSubmit={async (input) => {
          const exit = await create({ payload: input, reactivityKeys: statusPageKeys });
          if (Exit.isSuccess(exit)) {
            await navigate({ to: "/status-pages/$id", params: { id: exit.value.id } });
          }
          return saveResult(exit);
        }}
      >
        <Button variant="ghost" nativeButton={false} render={<Link to="/status-pages" />}>
          {m.cancel()}
        </Button>
      </StatusPageForm>
    </Page>
  );
}

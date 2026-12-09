// One status page: open it, edit it, or delete it. It reads from the list of pages the app shell
// loads, so it renders at once.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { ArrowSquareOutIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { toast } from "sonner";

import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Section, SectionHeader, SectionTitle } from "#/components/section.tsx";
import { StatusPageForm } from "#/components/status-page-form.tsx";
import { StatusPageShare } from "#/components/status-page-share.tsx";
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
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import { statusPagePath } from "#/contracts/status.ts";
import type { StatusPage } from "#/contracts/status.ts";
import { Api, monitorsAtom, statusPageKeys, statusPagesAtom } from "#/lib/rpc.ts";
import { saveResult } from "#/lib/status-pages.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/status-pages/$id")({
  staticData: { crumb: StatusPageCrumb },
  component: StatusPageScreen,
});

function StatusPageCrumb(): string {
  const { id } = useParams({ from: "/_app/status-pages/$id" });
  const pages = AsyncResult.getOrElse(useAtomValue(statusPagesAtom), () => []);
  return pages.find((page) => page.id === id)?.name ?? "…";
}

function StatusPageScreen() {
  const { id } = Route.useParams();
  const result = useAtomValue(statusPagesAtom);

  return (
    <Page className="max-w-2xl">
      <ResultView result={result}>
        {(pages) => {
          const page = pages.find((candidate) => candidate.id === id);
          return page === undefined ? <PageNotFound /> : <StatusPageEditor page={page} />;
        }}
      </ResultView>
    </Page>
  );
}

function StatusPageEditor({ page }: { readonly page: StatusPage }) {
  const update = useAtomSet(Api.mutation("updateStatusPage"), { mode: "promiseExit" });
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []).map(
    (summary) => summary.monitor,
  );
  const { id, createdAt: _, ...initial } = page;

  return (
    <>
      <PageHeader>
        <PageHeading>
          <div className="flex items-center gap-3">
            <PageTitle>{page.name}</PageTitle>
            <Badge variant={page.enabled ? "secondary" : "outline"}>
              {page.enabled ? m.status_page_live() : m.status_page_off()}
            </Badge>
          </div>
          <PageDescription>{statusPagePath(page.slug)}</PageDescription>
        </PageHeading>
        {page.enabled && (
          <PageActions>
            <Button
              variant="outline"
              nativeButton={false}
              render={<a href={statusPagePath(page.slug)} target="_blank" rel="noreferrer" />}
            >
              <ArrowSquareOutIcon />
              {m.status_page_open()}
            </Button>
          </PageActions>
        )}
      </PageHeader>
      <div className="flex flex-col gap-10">
        <StatusPageForm
          // A fresh form per page, so moving between pages never keeps the last one's values.
          key={id}
          initial={initial}
          monitors={monitors}
          submitLabel={m.save()}
          onSubmit={async (input) => {
            const exit = await update({
              payload: { id, ...input },
              reactivityKeys: statusPageKeys,
            });
            if (Exit.isSuccess(exit)) {
              toast.success(m.status_page_saved());
            }
            return saveResult(exit);
          }}
        />
        <StatusPageShare page={page} />
        <DangerZone page={page} />
      </div>
    </>
  );
}

function DangerZone({ page }: { readonly page: StatusPage }) {
  const navigate = useNavigate();
  const remove = useAtomSet(Api.mutation("deleteStatusPage"), { mode: "promiseExit" });
  return (
    <Section>
      <SectionHeader>
        <SectionTitle>{m.monitor_danger_zone()}</SectionTitle>
      </SectionHeader>
      <div className="overflow-hidden rounded-lg border">
        <div className="flex flex-col gap-1 p-4">
          <h3 className="text-sm font-medium">{m.status_page_delete()}</h3>
          <p className="font-mono text-sm text-muted-foreground">
            {m.status_page_delete_description()}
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
                  {m.status_page_delete_title({ name: page.name })}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {m.status_page_delete_description()}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={async () => {
                    const exit = await remove({
                      payload: { id: page.id },
                      reactivityKeys: statusPageKeys,
                    });
                    if (Exit.isFailure(exit)) {
                      toast.error(m.action_failed());
                      return;
                    }
                    await navigate({ to: "/status-pages" });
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

function PageNotFound() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MagnifyingGlassIcon />
        </EmptyMedia>
        <EmptyTitle>{m.status_page_missing_title()}</EmptyTitle>
        <EmptyDescription>{m.status_page_missing_description()}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

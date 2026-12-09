// Every status page: where it lives, how many monitors it lists, and a switch to take it offline.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { BrowserIcon, PlusIcon } from "@phosphor-icons/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import * as Exit from "effect/Exit";
import { useState } from "react";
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
import { EmptyRow, EmptyRowHint } from "#/components/section.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Switch } from "#/components/ui/switch.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import type { StatusPage } from "#/contracts/status.ts";
import { Api, statusPageKeys, statusPagesAtom } from "#/lib/rpc.ts";
import { statusPagePath } from "#/contracts/status.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/status-pages/")({
  head: () => ({ meta: [{ title: m.nav_status_pages() }] }),
  component: StatusPages,
});

function StatusPages() {
  const result = useAtomValue(statusPagesAtom);

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_status_pages()}</PageTitle>
          <PageDescription>{m.status_pages_description()}</PageDescription>
        </PageHeading>
        <PageActions>
          <Button nativeButton={false} render={<Link to="/status-pages/new" />}>
            <PlusIcon />
            {m.status_page_new()}
          </Button>
        </PageActions>
      </PageHeader>

      <ResultView result={result}>
        {(pages) =>
          pages.length === 0 ? (
            <EmptyRow>
              <BrowserIcon className="text-muted-foreground" />
              {m.status_pages_empty_title()}
              <EmptyRowHint>{m.status_pages_empty_description()}</EmptyRowHint>
            </EmptyRow>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader className="bg-card">
                  <TableRow>
                    <TableHead className="pl-4">{m.status_page_name()}</TableHead>
                    <TableHead>{m.status_page_slug()}</TableHead>
                    <TableHead className="text-right">{m.status_page_monitors()}</TableHead>
                    <TableHead className="w-24 pr-4 text-right">
                      {m.status_page_enabled()}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pages.map((page) => (
                    <PageRow key={page.id} page={page} />
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        }
      </ResultView>
    </Page>
  );
}

function PageRow({ page }: { readonly page: StatusPage }) {
  const update = useAtomSet(Api.mutation("updateStatusPage"), { mode: "promiseExit" });
  const [pending, setPending] = useState(false);
  const { createdAt: _, ...input } = page;

  return (
    <TableRow>
      <TableCell className="pl-4 font-medium">
        <Link to="/status-pages/$id" params={{ id: page.id }} className="hover:underline">
          {page.name}
        </Link>
      </TableCell>
      <TableCell className="font-mono text-muted-foreground">
        {page.enabled ? (
          <a
            href={statusPagePath(page.slug)}
            target="_blank"
            rel="noreferrer"
            className="hover:text-foreground hover:underline"
          >
            {statusPagePath(page.slug)}
          </a>
        ) : (
          statusPagePath(page.slug)
        )}
      </TableCell>
      <TableCell className="text-right font-mono tabular-nums">{page.monitorIds.length}</TableCell>
      <TableCell className="pr-4 text-right">
        <Switch
          aria-label={m.status_page_enabled()}
          checked={page.enabled}
          disabled={pending}
          onCheckedChange={async (enabled) => {
            setPending(true);
            const exit = await update({
              payload: { ...input, enabled },
              reactivityKeys: statusPageKeys,
            });
            setPending(false);
            if (Exit.isFailure(exit)) {
              toast.error(m.action_failed());
            }
          }}
        />
      </TableCell>
    </TableRow>
  );
}

// Notification channels: where alerts go when a monitor goes down or comes back up. Channels are
// created and edited in a sheet, so the list stays in view.
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { BellIcon, PaperPlaneTiltIcon, PlusIcon } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Cause from "effect/Cause";
import * as Exit from "effect/Exit";
import { useState } from "react";
import { toast } from "sonner";

import { ChannelForm } from "#/components/channel-form/channel-form.tsx";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import type { Monitor } from "#/contracts/monitors.ts";
import type { Channel } from "#/contracts/notifications.ts";
import { providerLabel, toChannelDraft } from "#/lib/channels.ts";
import { Api, channelKeys, channelsAtom, monitorsAtom, preload } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/notifications")({
  head: () => ({ meta: [{ title: m.nav_notifications() }] }),
  staticData: { crumb: () => m.nav_notifications(), crumbIcon: BellIcon },
  loader: () => preload(channelsAtom),
  component: Notifications,
});

/** The channel in the sheet: a new one, an existing one, or none while the sheet is closed. */
type Editing = { readonly kind: "new" } | { readonly kind: "edit"; readonly channel: Channel };

const FORM_ID = "channel-form";

function Notifications() {
  const result = useAtomValue(channelsAtom);
  const monitors = AsyncResult.getOrElse(useAtomValue(monitorsAtom), () => []).map(
    (summary) => summary.monitor,
  );
  const [editing, setEditing] = useState<Editing | null>(null);

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{m.nav_notifications()}</PageTitle>
          <PageDescription>{m.notifications_description()}</PageDescription>
        </PageHeading>
        <PageActions>
          <Button onClick={() => setEditing({ kind: "new" })}>
            <PlusIcon />
            {m.channel_new()}
          </Button>
        </PageActions>
      </PageHeader>

      <ResultView result={result}>
        {(channels) =>
          channels.length === 0 ? (
            <EmptyRow>
              <BellIcon className="text-muted-foreground" />
              {m.notifications_empty_title()}
              <EmptyRowHint>{m.notifications_empty_description()}</EmptyRowHint>
            </EmptyRow>
          ) : (
            <ChannelTable
              channels={channels}
              monitors={monitors}
              onEdit={(channel) => setEditing({ kind: "edit", channel })}
            />
          )
        }
      </ResultView>

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          {editing !== null && (
            <ChannelSheet
              // A fresh form per channel, so switching channels never keeps the last one's values.
              key={editing.kind === "edit" ? editing.channel.id : "new"}
              editing={editing}
              monitors={monitors}
              onDone={() => setEditing(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </Page>
  );
}

function ChannelTable(props: {
  readonly channels: ReadonlyArray<Channel>;
  readonly monitors: ReadonlyArray<Monitor>;
  readonly onEdit: (channel: Channel) => void;
}) {
  const test = useAtomSet(Api.mutation("testChannel"), { mode: "promiseExit" });
  const names = new Map(props.monitors.map((monitor) => [monitor.id, monitor.name]));

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-card">
          <TableRow>
            <TableHead className="w-64 pl-4">{m.channel_name()}</TableHead>
            <TableHead>{m.channel_monitors()}</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">{m.actions()}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.channels.map((channel) => {
            const assigned = channel.monitorIds.flatMap((id) => names.get(id) ?? []);
            return (
              <TableRow key={channel.id}>
                <TableCell className="max-w-64 pl-4">
                  <div className="flex flex-col">
                    <span className="truncate font-medium">{channel.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {providerLabel(channel.config.provider)}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="max-w-0 text-muted-foreground">
                  <span className="block truncate">
                    {assigned.length === 0 ? m.channel_monitors_none() : assigned.join(", ")}
                  </span>
                </TableCell>
                <TableCell className="pr-4">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        const exit = await test({ payload: { id: channel.id } });
                        if (Exit.isSuccess(exit)) {
                          toast.success(m.channel_test_sent({ name: channel.name }));
                          return;
                        }
                        const error = Cause.squash(exit.cause);
                        toast.error(m.channel_test_failed({ name: channel.name }), {
                          description:
                            typeof error === "object" &&
                            error !== null &&
                            "reason" in error &&
                            typeof error.reason === "string"
                              ? error.reason
                              : undefined,
                        });
                      }}
                    >
                      <PaperPlaneTiltIcon />
                      {m.channel_test()}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => props.onEdit(channel)}>
                      {m.edit()}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function ChannelSheet(props: {
  readonly editing: Editing;
  readonly monitors: ReadonlyArray<Monitor>;
  readonly onDone: () => void;
}) {
  const create = useAtomSet(Api.mutation("createChannel"), { mode: "promiseExit" });
  const update = useAtomSet(Api.mutation("updateChannel"), { mode: "promiseExit" });
  const remove = useAtomSet(Api.mutation("deleteChannel"), { mode: "promiseExit" });
  const channel = props.editing.kind === "edit" ? props.editing.channel : undefined;

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>{channel === undefined ? m.channel_new() : channel.name}</SheetTitle>
        <SheetDescription>{m.channel_sheet_description()}</SheetDescription>
      </SheetHeader>
      <div className="flex-1 overflow-y-auto p-4">
        <ChannelForm
          id={FORM_ID}
          initial={toChannelDraft(channel)}
          monitors={props.monitors}
          onSubmit={async (input) => {
            const exit =
              channel === undefined
                ? await create({ payload: input, reactivityKeys: channelKeys })
                : await update({
                    payload: { id: channel.id, ...input },
                    reactivityKeys: channelKeys,
                  });
            if (Exit.isFailure(exit)) {
              return false;
            }
            toast.success(m.channel_saved({ name: input.name }));
            props.onDone();
            return true;
          }}
        />
      </div>
      <SheetFooter className="flex-row border-t">
        {channel !== undefined && (
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="destructive" className="mr-auto" />}>
              {m.delete()}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {m.channel_delete_title({ name: channel.name })}
                </AlertDialogTitle>
                <AlertDialogDescription>{m.channel_delete_description()}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={async () => {
                    const exit = await remove({
                      payload: { id: channel.id },
                      reactivityKeys: channelKeys,
                    });
                    if (Exit.isFailure(exit)) {
                      toast.error(m.action_failed());
                      return;
                    }
                    props.onDone();
                  }}
                >
                  {m.delete()}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <Button
          variant="ghost"
          className={channel === undefined ? "ml-auto" : ""}
          onClick={props.onDone}
        >
          {m.cancel()}
        </Button>
        <Button type="submit" form={FORM_ID}>
          {m.save()}
        </Button>
      </SheetFooter>
    </>
  );
}

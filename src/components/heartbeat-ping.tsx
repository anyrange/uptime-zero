// A heartbeat's ping URL: copy it, rotate its token, and snippets that call it from a job.
import { useAtomSet } from "@effect/atom-react";
import { ArrowsClockwiseIcon, CopyIcon } from "@phosphor-icons/react";
import * as Exit from "effect/Exit";
import { toast } from "sonner";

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs.tsx";
import { pingSnippets, pingUrl } from "#/lib/heartbeat.ts";
import type { SnippetKind } from "#/lib/heartbeat.ts";
import { Api, monitorKeys } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

const snippetLabel = (kind: SnippetKind) =>
  kind === "cron"
    ? m.heartbeat_snippet_cron()
    : kind === "curl"
      ? m.heartbeat_snippet_curl()
      : m.heartbeat_snippet_github();

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(m.heartbeat_copied());
  } catch {
    toast.error(m.action_failed());
  }
}

export function HeartbeatPing(props: {
  readonly monitorId: string;
  readonly token: string;
  readonly intervalMinutes: number;
}) {
  const url = pingUrl(window.location.origin, props.token);
  const snippets = pingSnippets(url, props.intervalMinutes);
  const rotate = useAtomSet(Api.mutation("rotatePingToken"), { mode: "promiseExit" });

  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <code className="min-w-0 flex-1 font-mono text-sm break-all">{url}</code>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void copy(url)}>
            <CopyIcon />
            {m.heartbeat_copy()}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>
              <ArrowsClockwiseIcon />
              {m.heartbeat_rotate()}
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{m.heartbeat_rotate_title()}</AlertDialogTitle>
                <AlertDialogDescription>{m.heartbeat_rotate_description()}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={async () => {
                    const exit = await rotate({
                      payload: { id: props.monitorId },
                      reactivityKeys: monitorKeys,
                    });
                    if (Exit.isFailure(exit)) {
                      toast.error(m.action_failed());
                    }
                  }}
                >
                  {m.heartbeat_rotate()}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      <Tabs defaultValue={snippets[0]?.kind} className="gap-0 border-t bg-card">
        <TabsList variant="line" className="px-2 pt-2">
          {snippets.map(({ kind }) => (
            <TabsTrigger key={kind} value={kind} className="font-mono">
              {snippetLabel(kind)}
            </TabsTrigger>
          ))}
        </TabsList>
        {snippets.map(({ kind, code }) => (
          <TabsContent key={kind} value={kind} className="flex items-start gap-2 p-4">
            <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-5 text-muted-foreground">
              {code}
            </pre>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={m.heartbeat_copy()}
              onClick={() => void copy(code)}
            >
              <CopyIcon />
            </Button>
          </TabsContent>
        ))}
      </Tabs>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground">{m.heartbeat_ping_hint()}</p>
    </div>
  );
}

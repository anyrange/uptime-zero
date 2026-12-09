// Read-only API tokens: the list (name, prefix, last use), creating one, which shows its secret
// this once, and revoking one.
import { useAtomSet } from "@effect/atom-react";
import { CopyIcon, KeyIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";
import { useState } from "react";
import { toast } from "sonner";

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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { ApiTokenName } from "#/contracts/access.ts";
import type { ApiToken, CreatedApiToken } from "#/contracts/access.ts";
import { copyText } from "#/lib/clipboard.ts";
import { formatDate, formatRelative } from "#/lib/format.ts";
import { accessKeys, Api } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

const isName = Schema.is(ApiTokenName);

export function ApiTokenList(props: { readonly tokens: ReadonlyArray<ApiToken> }) {
  if (props.tokens.length === 0) {
    return (
      <EmptyRow>
        <KeyIcon className="text-muted-foreground" />
        {m.api_tokens_empty_title()}
        <EmptyRowHint>{m.api_tokens_empty_description()}</EmptyRowHint>
      </EmptyRow>
    );
  }
  const now = Date.now();
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-card">
          <TableRow>
            <TableHead className="pl-4">{m.api_token_name()}</TableHead>
            <TableHead>{m.api_token_prefix()}</TableHead>
            <TableHead>{m.api_token_created()}</TableHead>
            <TableHead>{m.api_token_last_used()}</TableHead>
            <TableHead className="w-12 pr-4">
              <span className="sr-only">{m.api_token_revoke()}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.tokens.map((token) => (
            <TableRow key={token.id}>
              <TableCell className="pl-4 font-medium">{token.name}</TableCell>
              <TableCell className="font-mono text-muted-foreground">{token.prefix}…</TableCell>
              <TableCell className="font-mono text-muted-foreground">
                {formatDate(token.createdAt)}
              </TableCell>
              <TableCell className="font-mono text-muted-foreground">
                {token.lastUsedAt === null
                  ? m.api_token_never_used()
                  : formatRelative(token.lastUsedAt, now)}
              </TableCell>
              <TableCell className="pr-4 text-right">
                <RevokeToken token={token} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function RevokeToken({ token }: { readonly token: ApiToken }) {
  const revoke = useAtomSet(Api.mutation("revokeApiToken"), { mode: "promiseExit" });
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={m.api_token_revoke()} />}
      >
        <TrashIcon />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{m.api_token_revoke_title({ name: token.name })}</AlertDialogTitle>
          <AlertDialogDescription>{m.api_token_revoke_description()}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{m.cancel()}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={async () => {
              const exit = await revoke({
                payload: { id: token.id },
                reactivityKeys: accessKeys,
              });
              if (Exit.isFailure(exit)) {
                toast.error(m.action_failed());
              }
            }}
          >
            {m.api_token_revoke()}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The create button and its dialog: a name first, then the new token, shown this once. */
export function CreateApiToken() {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<CreatedApiToken>();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setCreated(undefined);
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <PlusIcon />
        {m.api_token_create()}
      </DialogTrigger>
      <DialogContent>
        {created === undefined ? (
          <NameStep onCreated={setCreated} />
        ) : (
          <SecretStep created={created} onDone={() => setOpen(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function NameStep(props: { readonly onCreated: (created: CreatedApiToken) => void }) {
  const create = useAtomSet(Api.mutation("createApiToken"), { mode: "promiseExit" });
  const [name, setName] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!isName(trimmed)) {
          setInvalid(true);
          return;
        }
        setPending(true);
        const exit = await create({ payload: { name: trimmed }, reactivityKeys: accessKeys });
        setPending(false);
        if (Exit.isFailure(exit)) {
          toast.error(m.action_failed());
          return;
        }
        props.onCreated(exit.value);
      }}
    >
      <DialogHeader>
        <DialogTitle>{m.api_token_create_title()}</DialogTitle>
        <DialogDescription>{m.api_token_create_description()}</DialogDescription>
      </DialogHeader>
      <Field data-invalid={invalid}>
        <FieldLabel htmlFor="api-token-name">{m.api_token_name()}</FieldLabel>
        <Input
          id="api-token-name"
          autoFocus
          autoComplete="off"
          placeholder={m.api_token_name_placeholder()}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setInvalid(false);
          }}
          aria-invalid={invalid}
        />
        {invalid ? (
          <FieldError>{m.api_token_name_invalid()}</FieldError>
        ) : (
          <FieldDescription>{m.api_token_name_description()}</FieldDescription>
        )}
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {m.api_token_create()}
        </Button>
      </DialogFooter>
    </form>
  );
}

function SecretStep(props: { readonly created: CreatedApiToken; readonly onDone: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{m.api_token_created_title({ name: props.created.token.name })}</DialogTitle>
        <DialogDescription>{m.api_token_created_description()}</DialogDescription>
      </DialogHeader>
      <div className="flex items-center gap-2 rounded-md border bg-muted/50 py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-xs" title={props.created.secret}>
          {props.created.secret}
        </code>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={m.copy()}
          onClick={() => void copyText(props.created.secret)}
        >
          <CopyIcon />
        </Button>
      </div>
      <DialogFooter>
        <Button onClick={props.onDone}>{m.done()}</Button>
      </DialogFooter>
    </div>
  );
}

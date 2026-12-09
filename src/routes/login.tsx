import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useState } from "react";

import { Button } from "#/components/ui/button.tsx";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { sessionAtom, signInOptionsAtom } from "#/lib/rpc.ts";
import { signIn } from "#/lib/session.ts";
import type { SignInResult } from "#/lib/session.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: m.login_title() }] }),
  component: Login,
});

const failureMessage = (result: Exclude<SignInResult, "ok">) =>
  ({
    invalid: m.login_invalid(),
    "rate-limited": m.login_rate_limited(),
    failed: m.login_failed(),
  })[result];

function Login() {
  const navigate = useNavigate();
  const refreshSession = useAtomRefresh(sessionAtom);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Exclude<SignInResult, "ok">>();
  const options = AsyncResult.getOrElse(useAtomValue(signInOptionsAtom), () => ({
    cloudflareAccess: false,
  }));

  return (
    <main className="flex min-h-svh flex-col p-4">
      <div className="flex items-center gap-2.5">
        <img src="/logo.svg" alt="" className="size-7 rounded-md" />
        <span className="text-sm font-medium">{m.app_name()}</span>
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{m.login_title()}</h1>
          <p className="font-mono text-sm text-muted-foreground">{m.login_description()}</p>
        </div>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setPending(true);
            const result = await signIn(password);
            setPending(false);
            if (result !== "ok") {
              return setFailure(result);
            }
            refreshSession();
            await navigate({ to: "/" });
          }}
        >
          <FieldGroup>
            <Field data-invalid={failure !== undefined}>
              <FieldLabel htmlFor="password">{m.login_password()}</FieldLabel>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                autoFocus
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={failure !== undefined}
              />
              {failure !== undefined && <FieldError>{failureMessage(failure)}</FieldError>}
            </Field>
            <Button type="submit" disabled={pending}>
              {m.login_submit()}
            </Button>
            {options.cloudflareAccess && (
              <>
                <FieldSeparator>{m.login_or()}</FieldSeparator>
                {/* A full navigation: Access signs the browser in at /auth/access, which sets the session. */}
                <Button variant="outline" nativeButton={false} render={<a href="/auth/access" />}>
                  {m.login_access()}
                </Button>
              </>
            )}
          </FieldGroup>
        </form>
      </div>
    </main>
  );
}

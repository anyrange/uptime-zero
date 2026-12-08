import { useAtomRefresh } from "@effect/atom-react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "#/components/ui/button.tsx";
import { Field, FieldError, FieldGroup, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { sessionAtom } from "#/lib/rpc.ts";
import { type SignInResult, signIn } from "#/lib/session.ts";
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

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col p-4">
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
              if (result !== "ok") return setFailure(result);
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
            </FieldGroup>
          </form>
        </div>
      </div>
      <div className="hidden flex-col justify-center gap-4 border-l bg-card p-16 lg:flex">
        <p className="max-w-md text-3xl font-semibold tracking-tight">{m.login_pitch_title()}</p>
        <p className="max-w-md font-mono text-sm text-muted-foreground">
          {m.login_pitch_description()}
        </p>
      </div>
    </main>
  );
}

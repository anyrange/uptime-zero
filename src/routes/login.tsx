import { useAtomRefresh } from "@effect/atom-react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "#/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "#/components/ui/card.tsx";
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
    <main className="flex min-h-svh items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{m.login_title()}</CardTitle>
          <CardDescription>{m.login_description()}</CardDescription>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
    </main>
  );
}

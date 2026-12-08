// Everything behind sign-in. The session check is an RPC, so an expired cookie lands here too.
import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { PulseIcon, SignOutIcon } from "@phosphor-icons/react";
import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";

import { ResultView } from "#/components/result-view.tsx";
import { Button } from "#/components/ui/button.tsx";
import { sessionAtom } from "#/lib/rpc.ts";
import { signOut } from "#/lib/session.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const session = useAtomValue(sessionAtom);
  return (
    <ResultView result={session}>
      {() => (
        <div className="flex min-h-svh flex-col">
          <AppHeader />
          <Outlet />
        </div>
      )}
    </ResultView>
  );
}

const navLinkClass =
  "rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:text-foreground";

function AppHeader() {
  const navigate = useNavigate();
  const refreshSession = useAtomRefresh(sessionAtom);
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-6 px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <PulseIcon className="size-5" />
          {m.app_name()}
        </Link>
        <nav className="flex items-center gap-1">
          <Link to="/" activeOptions={{ exact: true }} className={navLinkClass}>
            {m.nav_monitors()}
          </Link>
          <Link to="/incidents" className={navLinkClass}>
            {m.nav_incidents()}
          </Link>
          <Link to="/status" className={navLinkClass}>
            {m.nav_status_page()}
          </Link>
        </nav>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={async () => {
            await signOut();
            refreshSession();
            await navigate({ to: "/login" });
          }}
        >
          <SignOutIcon />
          {m.sign_out()}
        </Button>
      </div>
    </header>
  );
}

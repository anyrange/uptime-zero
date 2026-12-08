import { createFileRoute, Outlet } from "@tanstack/react-router";

import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors")({
  staticData: { crumb: () => m.nav_monitors() },
  component: Outlet,
});

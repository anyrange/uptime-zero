import { createFileRoute, Outlet } from "@tanstack/react-router";

import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/maintenance")({
  staticData: { crumb: () => m.nav_maintenance() },
  component: Outlet,
});

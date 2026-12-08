import { createFileRoute, Outlet } from "@tanstack/react-router";

import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/status-pages")({
  staticData: { crumb: () => m.nav_status_pages() },
  component: Outlet,
});

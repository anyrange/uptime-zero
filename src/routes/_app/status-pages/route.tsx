import { createFileRoute, Outlet } from "@tanstack/react-router";
import { BroadcastIcon } from "@phosphor-icons/react";

import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/status-pages")({
  staticData: { crumb: () => m.nav_status_pages(), crumbIcon: BroadcastIcon },
  component: Outlet,
});

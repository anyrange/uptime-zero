import { createFileRoute, Outlet } from "@tanstack/react-router";
import { CalendarBlankIcon } from "@phosphor-icons/react";

import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/maintenance")({
  staticData: { crumb: () => m.nav_maintenance(), crumbIcon: CalendarBlankIcon },
  component: Outlet,
});

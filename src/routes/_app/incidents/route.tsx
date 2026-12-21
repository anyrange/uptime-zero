import { createFileRoute, Outlet } from "@tanstack/react-router";
import { MegaphoneIcon } from "@phosphor-icons/react";

import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/incidents")({
  staticData: { crumb: () => m.nav_incidents(), crumbIcon: MegaphoneIcon },
  component: Outlet,
});

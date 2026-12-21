import { createFileRoute, Outlet } from "@tanstack/react-router";
import { PulseIcon } from "@phosphor-icons/react";

import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_app/monitors")({
  staticData: { crumb: () => m.nav_monitors(), crumbIcon: PulseIcon },
  component: Outlet,
});

import "./styles.css";

import { RegistryContext } from "@effect/atom-react";
import type { Icon } from "@phosphor-icons/react";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { PagePending } from "#/components/pending-screen.tsx";
import { Toaster } from "#/components/ui/sonner.tsx";
import { TooltipProvider } from "#/components/ui/tooltip.tsx";
import { registry } from "#/lib/rpc.ts";

import { routeTree } from "./routeTree.gen.ts";

const router = createRouter({
  routeTree,
  // Hovering a link loads the next screen's data (route loaders `preload` their atoms), and a
  // loader that ran in the last 30 s is not run again: the atoms refetch on their own pace.
  defaultPreload: "intent",
  defaultStaleTime: 30_000,
  defaultPendingComponent: PagePending,
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
  interface StaticDataRouteOption {
    /** The route's label in the app shell's breadcrumb (src/routes/_app/route.tsx). */
    crumb?: React.ComponentType;
    /** Drawn before the crumb, for the sections the sidebar lists. */
    crumbIcon?: Icon;
  }
}

// Dark mode follows the system, live.
const dark = window.matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => document.documentElement.classList.toggle("dark", dark.matches);
applyTheme();
dark.addEventListener("change", applyTheme);

const root = document.getElementById("app");
if (root === null) {
  throw new Error("index.html has no #app element");
}

createRoot(root).render(
  <StrictMode>
    {/* One atom registry for the app, shared with the route loaders that preload into it. */}
    <RegistryContext.Provider value={registry}>
      <TooltipProvider>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
    </RegistryContext.Provider>
  </StrictMode>,
);

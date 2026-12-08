import "./styles.css";

import { RegistryProvider } from "@effect/atom-react";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { Toaster } from "#/components/ui/sonner.tsx";
import { TooltipProvider } from "#/components/ui/tooltip.tsx";

import { routeTree } from "./routeTree.gen.ts";

const router = createRouter({ routeTree, defaultPreload: "intent", scrollRestoration: true });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
  interface StaticDataRouteOption {
    /** The route's label in the app shell's breadcrumb (src/routes/_app/route.tsx). */
    crumb?: React.ComponentType;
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
    {/* One atom registry for the app: every RPC query and mutation resolves against it. */}
    <RegistryProvider>
      <TooltipProvider>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
    </RegistryProvider>
  </StrictMode>,
);

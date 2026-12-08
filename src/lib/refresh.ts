import { useAtomRefresh } from "@effect/atom-react";
import type * as Atom from "effect/reactivity/Atom";
import { useEffect } from "react";

/** Checks run once a minute, so screens that show them refetch at the same pace. */
export const REFRESH_MS = 60_000;

/** Refetches `atom` every `ms` while the page is visible. */
export function useRefreshEvery(atom: Atom.Atom<unknown>, ms = REFRESH_MS) {
  const refresh = useAtomRefresh(atom);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }, ms);
    return () => clearInterval(timer);
  }, [refresh, ms]);
}

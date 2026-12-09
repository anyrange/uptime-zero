// One incident; its timeline and its edit form read the same `incidentAtom(id)`.
import { useAtomValue } from "@effect/atom-react";
import { createFileRoute, Outlet, useParams } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { incidentAtom, preload } from "#/lib/rpc.ts";

export const Route = createFileRoute("/_app/incidents/$id")({
  staticData: { crumb: IncidentCrumb },
  loader: ({ params }) => preload(incidentAtom(params.id)),
  component: Outlet,
});

function IncidentCrumb(): string {
  const { id } = useParams({ from: "/_app/incidents/$id" });
  const result = useAtomValue(incidentAtom(id));
  return AsyncResult.isSuccess(result) ? result.value.title : "…";
}

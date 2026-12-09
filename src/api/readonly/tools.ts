// The MCP endpoint's tools: each answers what the JSON API does for the same read (`ReadApi`).
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { makeTool, ToolError } from "./mcp.ts";
import { ReadApi } from "./ReadApi.ts";

const noArguments = Schema.Struct({});

const read = <A, E>(f: (api: ReadApi["Service"]) => Effect.Effect<A, E>) =>
  Effect.flatMap(Effect.service(ReadApi), f);

export const tools = [
  makeTool({
    name: "get_status",
    title: "Overall status",
    description:
      "How the monitored services are doing overall: the worst state among unpaused monitors, " +
      "how many monitors are in each state, and the open incidents.",
    parameters: noArguments,
    run: () => read((api) => api.status),
  }),
  makeTool({
    name: "list_monitors",
    title: "Monitors",
    description:
      "Every monitor with its type, target, current status, last check and 7-day uptime.",
    parameters: noArguments,
    run: () => read((api) => api.monitors),
  }),
  makeTool({
    name: "get_monitor",
    title: "Monitor detail",
    description:
      "One monitor by id (from list_monitors): uptime today, over 7 and 30 days, its latest " +
      "checks and its latest outages.",
    parameters: Schema.Struct({
      id: Schema.String.annotate({ description: "The monitor's id, from list_monitors" }),
    }),
    run: ({ id }) =>
      read((api) => api.monitor(id)).pipe(
        Effect.catchTag("MonitorNotFound", () =>
          Effect.fail(new ToolError({ message: `No monitor has the id ${id}` })),
        ),
      ),
  }),
  makeTool({
    name: "list_outages",
    title: "Outages",
    description:
      "The latest outages of every monitor, newest first: when each started, whether it is " +
      "resolved, and why the checks failed.",
    parameters: noArguments,
    run: () => read((api) => api.outages),
  }),
  makeTool({
    name: "list_incidents",
    title: "Incidents",
    description:
      "The latest incidents written for status pages, newest first, with their impact, state " +
      "and affected monitor ids.",
    parameters: noArguments,
    run: () => read((api) => api.incidents),
  }),
];

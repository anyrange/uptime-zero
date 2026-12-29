// A stateless MCP server over Streamable HTTP (https://modelcontextprotocol.io): each POST to /mcp
// is one JSON-RPC message, answered with one JSON object; no sessions, no SSE, no GET stream.
//
// It is dual-era. A request whose `_meta` names a protocol version is served by the stateless
// revision, 2026-07-28 (`server/discover`, version and method mirrored in headers). Anything else
// is a client of an earlier, handshake-based revision (`initialize`, `notifications/initialized`,
// `ping`); since the server keeps no state, it mints no session and the handshake only negotiates
// the version.
//
// Pure apart from running the tools, so the protocol is tested without HTTP or D1 (`mcp.test.ts`).
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import type * as JsonSchema from "effect/JsonSchema";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const MODERN_VERSIONS: ReadonlyArray<string> = ["2026-07-28"];
/** Handshake-based revisions; the first is offered to a client asking for one it does not know. */
export const LEGACY_VERSIONS: ReadonlyArray<string> = ["2025-11-25", "2025-06-18", "2025-03-26"];
const SUPPORTED_VERSIONS = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];
const LATEST_LEGACY_VERSION = "2025-11-25";

export const SERVER_INFO = { name: "uptime-zero", title: "Uptime Zero", version: "1.0.0" };
const INSTRUCTIONS =
  "Read-only access to an Uptime Zero installation: the overall status, monitors with their " +
  "checks and uptime, outages, and incidents. Times are ISO 8601; uptime is a share from 0 to 1.";

/** How long a client may reuse `server/discover` and `tools/list`: the tools only change on deploy. */
const LIST_TTL_MS = 60 * 60 * 1000;

const VERSION_META = "io.modelcontextprotocol/protocolVersion";
const SERVER_INFO_META = "io.modelcontextprotocol/serverInfo";

/** JSON-RPC and MCP error codes. */
export const ErrorCode = {
  parse: -32_700,
  invalidRequest: -32_600,
  methodNotFound: -32_601,
  invalidParams: -32_602,
  headerMismatch: -32_020,
  unsupportedVersion: -32_022,
} as const;

/** A failure the model can act on: it becomes a result with `isError`, not a protocol error. */
export class ToolError extends Data.TaggedError("ToolError")<{ readonly message: string }> {}

export interface Tool<R> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: JsonSchema.JsonSchema;
  /** Decodes the arguments, then runs the tool. */
  readonly call: (args: unknown) => Effect.Effect<unknown, ToolError, R>;
}

/**
 * MCP requires an object schema. Effect renders an empty struct as "any value but null", so a tool
 * without arguments gets the spec's recommended "an empty object".
 */
const objectSchema = (schema: JsonSchema.JsonSchema): JsonSchema.JsonSchema =>
  schema.type === "object" ? schema : { type: "object", additionalProperties: false };

/** A tool whose arguments are `parameters`; arguments that do not decode are a tool error. */
export const makeTool = <A, I, R>(spec: {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly parameters: Schema.Codec<A, I>;
  readonly run: (args: A) => Effect.Effect<unknown, ToolError, R>;
}): Tool<R> => ({
  name: spec.name,
  title: spec.title,
  description: spec.description,
  inputSchema: objectSchema(
    Schema.toJsonSchemaDocument(spec.parameters, { onExcessProperty: "error" }).schema,
  ),
  call: (args) =>
    Schema.decodeUnknownEffect(spec.parameters)(args ?? {}).pipe(
      Effect.mapError((error) => new ToolError({ message: `Invalid arguments: ${error.message}` })),
      Effect.flatMap(spec.run),
    ),
});

/** One JSON-RPC request or notification; only the parameters this server reads are decoded. */
const Message = Schema.Struct({
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.optional(Schema.Union([Schema.String, Schema.Number])),
  method: Schema.String,
  params: Schema.optional(
    Schema.Struct({
      _meta: Schema.optional(Schema.Struct({ [VERSION_META]: Schema.optional(Schema.String) })),
      /** `initialize`'s requested version. */
      protocolVersion: Schema.optional(Schema.String),
      /** `tools/call`'s tool and arguments. */
      name: Schema.optional(Schema.String),
      arguments: Schema.optional(Schema.Unknown),
    }),
  ),
});
type Message = typeof Message.Type;
type Params = NonNullable<Message["params"]>;
type RequestId = string | number;

const CAPABILITIES = { tools: {} };

interface ToolListing {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: JsonSchema.JsonSchema;
  readonly annotations: {
    /** Repeated here for clients from before tools had a `title` of their own. */
    readonly title: string;
    readonly readOnlyHint: boolean;
    readonly openWorldHint: boolean;
  };
}

interface CallResult {
  readonly content: ReadonlyArray<{ readonly type: "text"; readonly text: string }>;
  readonly structuredContent?: unknown;
  readonly isError: boolean;
}

/** What each method answers. */
type McpResult =
  | {
      readonly supportedVersions: ReadonlyArray<string>;
      readonly capabilities: typeof CAPABILITIES;
      readonly instructions: string;
      readonly ttlMs: number;
      readonly cacheScope: "private";
    }
  | {
      readonly tools: ReadonlyArray<ToolListing>;
      readonly ttlMs?: number;
      readonly cacheScope?: "private";
    }
  | CallResult
  | {
      readonly protocolVersion: string;
      readonly capabilities: typeof CAPABILITIES;
      readonly serverInfo: typeof SERVER_INFO;
      readonly instructions: string;
    }
  /** `ping`'s empty result. */
  | { readonly protocolVersion?: never };

interface UnsupportedVersionData {
  readonly supported: ReadonlyArray<string>;
  readonly requested: string;
}

export type JsonRpcResponse = {
  readonly jsonrpc: "2.0";
  readonly id: RequestId | null;
} & (
  | {
      readonly result: McpResult & {
        /** The stateless revision's results say they are final and who answered. */
        readonly resultType?: "complete";
        readonly _meta?: { readonly [SERVER_INFO_META]: typeof SERVER_INFO };
      };
    }
  | {
      readonly error: {
        readonly code: number;
        readonly message: string;
        readonly data?: UnsupportedVersionData;
      };
    }
);

export interface McpRequest {
  readonly method: string;
  /** Lower-case names, as the HTTP layer gives them. */
  readonly headers: Readonly<Partial<Record<string, string>>>;
  /** The parsed body; `undefined` when it was not JSON. */
  readonly body: unknown;
  /** The endpoint's own origin: a browser page from anywhere else may not call it. */
  readonly origin: string;
}

export interface McpResponse {
  readonly status: number;
  /** None for an accepted notification. */
  readonly body?: JsonRpcResponse;
}

const failure = (
  status: number,
  id: RequestId | null,
  code: number,
  message: string,
  data?: UnsupportedVersionData,
): Effect.Effect<McpResponse> =>
  Effect.succeed({
    status,
    body: {
      jsonrpc: "2.0",
      id,
      error: data === undefined ? { code, message } : { code, message, data },
    },
  });

const unsupportedVersion = (id: RequestId | null, requested: string) =>
  failure(400, id, ErrorCode.unsupportedVersion, "Unsupported protocol version", {
    supported: SUPPORTED_VERSIONS,
    requested,
  });

/** A header value as the client meant it: `=?base64?…?=` is base64 of UTF-8. */
export function decodeHeaderValue(value: string): string | undefined {
  const match = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(value);
  if (match === null) {
    return value;
  }
  try {
    const binary = atob(match[1] ?? "");
    return new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(binary, (char) => char.charCodeAt(0)),
    );
  } catch {
    return undefined;
  }
}

const toolList = <R>(tools: ReadonlyArray<Tool<R>>): ReadonlyArray<ToolListing> =>
  tools.map((tool) => ({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: { title: tool.title, readOnlyHint: true, openWorldHint: false },
  }));

/** A `tools/call` ends in a result, or, for an unknown tool, in a protocol error. */
type CallOutcome =
  | ({ readonly _tag: "Result" } & CallResult)
  | { readonly _tag: "UnknownTool"; readonly name: string };

const callTool = <R>(
  tools: ReadonlyArray<Tool<R>>,
  params: Params,
): Effect.Effect<CallOutcome, never, R> => {
  const name = params.name ?? "";
  const tool = tools.find((candidate) => candidate.name === name);
  if (tool === undefined) {
    return Effect.succeed({ _tag: "UnknownTool", name });
  }
  return tool.call(params.arguments).pipe(
    Effect.map((value): CallOutcome => ({
      _tag: "Result",
      content: [{ type: "text", text: JSON.stringify(value) }],
      structuredContent: value,
      isError: false,
    })),
    Effect.catch((error) =>
      Effect.succeed<CallOutcome>({
        _tag: "Result",
        content: [{ type: "text", text: error.message }],
        isError: true,
      }),
    ),
  );
};

/** Answers `tools/call` with `wrap`ped result, or an Invalid params error for an unknown tool. */
const answerCall = <R>(
  tools: ReadonlyArray<Tool<R>>,
  id: RequestId,
  params: Params,
  wrap: (result: CallResult) => McpResponse,
) =>
  callTool(tools, params).pipe(
    Effect.flatMap((outcome) => {
      if (outcome._tag === "UnknownTool") {
        return failure(200, id, ErrorCode.invalidParams, `Unknown tool: ${outcome.name}`);
      }
      const { _tag, ...result } = outcome;
      return Effect.succeed(wrap(result));
    }),
  );

/** A request of the stateless revision. */
const modern = <R>(
  request: McpRequest,
  tools: ReadonlyArray<Tool<R>>,
  id: RequestId,
  message: Message,
  version: string,
): Effect.Effect<McpResponse, never, R> => {
  const { method } = message;
  const params = message.params ?? {};
  if (!MODERN_VERSIONS.includes(version)) {
    return unsupportedVersion(id, version);
  }
  // Intermediaries may route on the headers, so they must say what the body says.
  if (request.headers["mcp-protocol-version"] !== version) {
    return failure(400, id, ErrorCode.headerMismatch, "Header mismatch: MCP-Protocol-Version");
  }
  if (request.headers["mcp-method"] !== method) {
    return failure(400, id, ErrorCode.headerMismatch, "Header mismatch: Mcp-Method");
  }
  if (method === "tools/call") {
    const name = request.headers["mcp-name"];
    if (name === undefined || decodeHeaderValue(name) !== params.name) {
      return failure(400, id, ErrorCode.headerMismatch, "Header mismatch: Mcp-Name");
    }
  }
  const complete = (result: McpResult): McpResponse => ({
    status: 200,
    body: {
      jsonrpc: "2.0",
      id,
      result: { resultType: "complete", ...result, _meta: { [SERVER_INFO_META]: SERVER_INFO } },
    },
  });
  switch (method) {
    case "server/discover":
      return Effect.succeed(
        complete({
          supportedVersions: SUPPORTED_VERSIONS,
          capabilities: CAPABILITIES,
          instructions: INSTRUCTIONS,
          ttlMs: LIST_TTL_MS,
          cacheScope: "private",
        }),
      );
    case "tools/list":
      return Effect.succeed(
        complete({ tools: toolList(tools), ttlMs: LIST_TTL_MS, cacheScope: "private" }),
      );
    case "tools/call":
      return answerCall(tools, id, params, complete);
    default:
      return failure(404, id, ErrorCode.methodNotFound, `Method not found: ${method}`);
  }
};

/** A request of a handshake-based revision. */
const legacy = <R>(
  tools: ReadonlyArray<Tool<R>>,
  id: RequestId,
  message: Message,
): Effect.Effect<McpResponse, never, R> => {
  const params = message.params ?? {};
  const ok = (result: McpResult): McpResponse => ({
    status: 200,
    body: { jsonrpc: "2.0", id, result },
  });
  switch (message.method) {
    case "initialize": {
      const requested = params.protocolVersion;
      return Effect.succeed(
        ok({
          protocolVersion:
            requested !== undefined && LEGACY_VERSIONS.includes(requested)
              ? requested
              : LATEST_LEGACY_VERSION,
          capabilities: CAPABILITIES,
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        }),
      );
    }
    case "ping":
      return Effect.succeed(ok({}));
    case "tools/list":
      return Effect.succeed(ok({ tools: toolList(tools) }));
    case "tools/call":
      return answerCall(tools, id, params, ok);
    default:
      return failure(200, id, ErrorCode.methodNotFound, `Method not found: ${message.method}`);
  }
};

const decodeMessage = Schema.decodeUnknownOption(Message);

/** Answers one HTTP request to the MCP endpoint. */
export const handle = <R>(
  request: McpRequest,
  tools: ReadonlyArray<Tool<R>>,
): Effect.Effect<McpResponse, never, R> => {
  const origin = request.headers.origin;
  if (origin !== undefined && origin !== request.origin) {
    return failure(403, null, ErrorCode.invalidRequest, "Origin not allowed");
  }
  // No standalone stream and no sessions to end.
  if (request.method !== "POST") {
    return Effect.succeed({ status: 405 });
  }
  if (request.body === undefined) {
    return failure(400, null, ErrorCode.parse, "Parse error");
  }
  const decoded = decodeMessage(request.body);
  if (Option.isNone(decoded)) {
    return failure(400, null, ErrorCode.invalidRequest, "Expected one JSON-RPC request");
  }
  const message = decoded.value;
  // A notification (`notifications/initialized` and the like) needs no answer.
  if (message.id === undefined) {
    return Effect.succeed({ status: 202 });
  }
  const version = message.params?._meta?.[VERSION_META];
  if (version !== undefined) {
    return modern(request, tools, message.id, message, version);
  }
  const headerVersion = request.headers["mcp-protocol-version"];
  if (headerVersion !== undefined && !LEGACY_VERSIONS.includes(headerVersion)) {
    return MODERN_VERSIONS.includes(headerVersion)
      ? failure(400, message.id, ErrorCode.headerMismatch, `Header mismatch: no ${VERSION_META}`)
      : unsupportedVersion(message.id, headerVersion);
  }
  return legacy(tools, message.id, message);
};

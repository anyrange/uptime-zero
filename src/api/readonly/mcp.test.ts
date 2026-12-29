import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import * as Mcp from "./mcp.ts";

const ORIGIN = "https://uptime.example.com";
const MODERN = "2026-07-28";
const META = { "io.modelcontextprotocol/protocolVersion": MODERN };

const tools = [
  Mcp.makeTool({
    name: "echo",
    title: "Echo",
    description: "Answers its argument",
    parameters: Schema.Struct({ text: Schema.String }),
    run: ({ text }) =>
      text === "fail"
        ? Effect.fail(new Mcp.ToolError({ message: "It failed" }))
        : Effect.succeed({ text }),
  }),
  Mcp.makeTool({
    name: "now",
    title: "Now",
    description: "Takes no arguments",
    parameters: Schema.Struct({}),
    run: () => Effect.succeed({ now: 0 }),
  }),
];

const post = (body: unknown, headers: Readonly<Record<string, string>> = {}) =>
  Mcp.handle({ method: "POST", headers, body, origin: ORIGIN }, tools);

interface CallParams {
  readonly name?: string;
  readonly arguments?: unknown;
}

/** A request of the stateless revision, with the headers that mirror its body. */
const modern = (
  method: string,
  params: CallParams = {},
  headers: Readonly<Record<string, string>> = {},
) =>
  post(
    { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: META } },
    { "mcp-protocol-version": MODERN, "mcp-method": method, ...headers },
  );

describe("MCP, stateless revision", () => {
  it.effect("discovers the versions, capabilities and server", () =>
    Effect.gen(function* () {
      const response = yield* modern("server/discover");
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: 1,
        result: {
          resultType: "complete",
          supportedVersions: [MODERN, "2025-11-25", "2025-06-18", "2025-03-26"],
          capabilities: { tools: {} },
          _meta: { "io.modelcontextprotocol/serverInfo": { name: "uptime-zero" } },
        },
      });
    }),
  );

  it.effect("lists the tools as read-only, with a JSON Schema of their arguments", () =>
    Effect.gen(function* () {
      const response = yield* modern("tools/list");
      expect(response.body).toMatchObject({
        result: {
          resultType: "complete",
          tools: [
            {
              name: "echo",
              annotations: { title: "Echo", readOnlyHint: true },
              inputSchema: {
                type: "object",
                properties: { text: { type: "string" } },
                required: ["text"],
              },
            },
            { name: "now", inputSchema: { type: "object", additionalProperties: false } },
          ],
        },
      });
    }),
  );

  it.effect("calls a tool, with structured content and its JSON as text", () =>
    Effect.gen(function* () {
      const response = yield* modern(
        "tools/call",
        { name: "echo", arguments: { text: "hi" } },
        { "mcp-name": "echo" },
      );
      expect(response.body).toMatchObject({
        result: {
          resultType: "complete",
          content: [{ type: "text", text: '{"text":"hi"}' }],
          structuredContent: { text: "hi" },
          isError: false,
        },
      });
    }),
  );

  it.effect("reports a tool's failure and bad arguments as tool errors", () =>
    Effect.gen(function* () {
      const failed = yield* modern(
        "tools/call",
        { name: "echo", arguments: { text: "fail" } },
        { "mcp-name": "echo" },
      );
      expect(failed.body).toMatchObject({
        result: { content: [{ type: "text", text: "It failed" }], isError: true },
      });
      const invalid = yield* modern(
        "tools/call",
        { name: "echo", arguments: { text: 1 } },
        { "mcp-name": "echo" },
      );
      expect(invalid.body).toMatchObject({ result: { isError: true } });
    }),
  );

  it.effect("rejects an unknown tool and an unknown method", () =>
    Effect.gen(function* () {
      const tool = yield* modern("tools/call", { name: "nope" }, { "mcp-name": "nope" });
      expect(tool.body).toMatchObject({ error: { code: Mcp.ErrorCode.invalidParams } });
      const method = yield* modern("ping");
      expect(method.status).toBe(404);
      expect(method.body).toMatchObject({ error: { code: Mcp.ErrorCode.methodNotFound } });
    }),
  );

  it.effect("rejects headers that do not say what the body says", () =>
    Effect.gen(function* () {
      for (const response of [
        yield* modern("tools/list", {}, { "mcp-protocol-version": "2025-11-25" }),
        yield* modern("tools/list", {}, { "mcp-method": "server/discover" }),
        yield* modern("tools/call", { name: "echo", arguments: { text: "hi" } }),
        yield* modern(
          "tools/call",
          { name: "echo", arguments: { text: "hi" } },
          { "mcp-name": "other" },
        ),
      ]) {
        expect(response.status).toBe(400);
        expect(response.body).toMatchObject({ error: { code: Mcp.ErrorCode.headerMismatch } });
      }
      // A base64-encoded name is decoded before comparing.
      const encoded = yield* modern(
        "tools/call",
        { name: "echo", arguments: { text: "hi" } },
        { "mcp-name": `=?base64?${btoa("echo")}?=` },
      );
      expect(encoded.status).toBe(200);
    }),
  );

  it.effect("names the supported versions to a client asking for another", () =>
    Effect.gen(function* () {
      const response = yield* post(
        {
          jsonrpc: "2.0",
          id: 7,
          method: "tools/list",
          params: { _meta: { "io.modelcontextprotocol/protocolVersion": "2099-01-01" } },
        },
        { "mcp-protocol-version": "2099-01-01", "mcp-method": "tools/list" },
      );
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        id: 7,
        error: {
          code: Mcp.ErrorCode.unsupportedVersion,
          data: { requested: "2099-01-01", supported: expect.arrayContaining([MODERN]) },
        },
      });
    }),
  );
});

describe("MCP, handshake-based revisions", () => {
  it.effect("negotiates a version on initialize, without a session", () =>
    Effect.gen(function* () {
      const response = yield* post({
        jsonrpc: "2.0",
        id: "init",
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "c" } },
      });
      expect(response).toEqual({
        status: 200,
        body: {
          jsonrpc: "2.0",
          id: "init",
          result: expect.objectContaining({
            protocolVersion: "2025-06-18",
            capabilities: { tools: {} },
            serverInfo: expect.objectContaining({ name: "uptime-zero" }),
          }),
        },
      });
      const unknown = yield* post({
        jsonrpc: "2.0",
        id: 2,
        method: "initialize",
        params: { protocolVersion: "2024-01-01" },
      });
      expect(unknown.body).toMatchObject({ result: { protocolVersion: "2025-11-25" } });
    }),
  );

  it.effect("accepts notifications with no body", () =>
    Effect.gen(function* () {
      expect(yield* post({ jsonrpc: "2.0", method: "notifications/initialized" })).toEqual({
        status: 202,
      });
    }),
  );

  it.effect("answers ping, tools/list and tools/call", () =>
    Effect.gen(function* () {
      const headers = { "mcp-protocol-version": "2025-11-25" };
      expect((yield* post({ jsonrpc: "2.0", id: 1, method: "ping" }, headers)).body).toEqual({
        jsonrpc: "2.0",
        id: 1,
        result: {},
      });
      const list = yield* post({ jsonrpc: "2.0", id: 2, method: "tools/list" }, headers);
      expect(list.body).toMatchObject({ result: { tools: [{ name: "echo" }, { name: "now" }] } });
      expect(list.body).not.toMatchObject({ result: { resultType: "complete" } });
      const call = yield* post(
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "echo", arguments: { text: "hi" } },
        },
        headers,
      );
      expect(call.body).toMatchObject({ result: { structuredContent: { text: "hi" } } });
    }),
  );

  it.effect("rejects an unsupported version header", () =>
    Effect.gen(function* () {
      const response = yield* post(
        { jsonrpc: "2.0", id: 1, method: "tools/list" },
        { "mcp-protocol-version": "2024-01-01" },
      );
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: Mcp.ErrorCode.unsupportedVersion } });
    }),
  );
});

describe("MCP transport", () => {
  it.effect("allows only POST", () =>
    Effect.gen(function* () {
      for (const method of ["GET", "DELETE"]) {
        const response = yield* Mcp.handle(
          { method, headers: {}, body: undefined, origin: ORIGIN },
          tools,
        );
        expect(response.status).toBe(405);
      }
    }),
  );

  it.effect("refuses pages from other origins", () =>
    Effect.gen(function* () {
      const response = yield* post(
        { jsonrpc: "2.0", id: 1, method: "ping" },
        { origin: "https://evil.example" },
      );
      expect(response.status).toBe(403);
      const same = yield* post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: ORIGIN });
      expect(same.status).toBe(200);
    }),
  );

  it.effect("rejects bodies that are not one JSON-RPC request", () =>
    Effect.gen(function* () {
      const parse = yield* post(undefined);
      expect(parse.body).toMatchObject({ id: null, error: { code: Mcp.ErrorCode.parse } });
      for (const body of [
        [],
        [{ jsonrpc: "2.0", id: 1, method: "ping" }],
        { jsonrpc: "1.0", id: 1, method: "ping" },
        { jsonrpc: "2.0", id: 1 },
        { jsonrpc: "2.0", id: null, method: "ping" },
      ]) {
        const response = yield* post(body);
        expect(response.status).toBe(400);
        expect(response.body).toMatchObject({ error: { code: Mcp.ErrorCode.invalidRequest } });
      }
    }),
  );
});

describe("decodeHeaderValue", () => {
  it("decodes the base64 sentinel and passes plain values", () => {
    expect(Mcp.decodeHeaderValue("get_status")).toBe("get_status");
    expect(Mcp.decodeHeaderValue("=?base64?SGVsbG8sIOS4lueVjA==?=")).toBe("Hello, 世界");
    expect(Mcp.decodeHeaderValue("=?base64?/w==?=")).toBeUndefined();
  });
});

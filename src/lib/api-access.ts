// Where tools reach the installation with an API token, and how an MCP client is set up for it.

export const API_PATH = "/api/v1/";
export const MCP_PATH = "/mcp";

/** The MCP server's name in a client's configuration. */
const SERVER_NAME = "uptime-zero";

export const apiUrl = (origin: string) => `${origin}${API_PATH}`;
export const mcpUrl = (origin: string) => `${origin}${MCP_PATH}`;

/**
 * An `mcpServers` entry for clients that read one (Claude Code's `.mcp.json`, Cursor and others):
 * the endpoint over HTTP, with the token as a bearer header.
 */
export function mcpClientConfig(origin: string, token: string): string {
  const config = {
    mcpServers: {
      [SERVER_NAME]: {
        type: "http",
        url: mcpUrl(origin),
        headers: { Authorization: `Bearer ${token}` },
      },
    },
  };
  return JSON.stringify(config, null, 2);
}

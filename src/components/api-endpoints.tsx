// Where tools use an API token: the MCP endpoint, with a client configuration to copy, and the
// read-only JSON API.
import { CopyIcon } from "@phosphor-icons/react";

import { Button } from "#/components/ui/button.tsx";
import { apiUrl, mcpClientConfig, mcpUrl } from "#/lib/api-access.ts";
import { copyText } from "#/lib/clipboard.ts";
import { m } from "#/paraglide/messages.js";

export function ApiEndpoints() {
  const origin = window.location.origin;
  const config = mcpClientConfig(origin, m.api_token_placeholder());
  return (
    <div className="divide-y overflow-hidden rounded-lg border">
      <EndpointRow value={mcpUrl(origin)}>
        <EndpointLabel>{m.mcp_endpoint()}</EndpointLabel>
      </EndpointRow>
      <EndpointRow value={apiUrl(origin)}>
        <EndpointLabel>{m.api_endpoint()}</EndpointLabel>
      </EndpointRow>
      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">{m.mcp_client_config()}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto"
            aria-label={m.copy()}
            onClick={() => void copyText(config)}
          >
            <CopyIcon />
          </Button>
        </div>
        <pre className="overflow-x-auto rounded-md bg-muted/50 p-3 font-mono text-xs">{config}</pre>
        <p className="text-xs text-muted-foreground">{m.mcp_client_config_hint()}</p>
      </div>
    </div>
  );
}

function EndpointRow(props: { readonly value: string; readonly children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      {props.children}
      <code className="min-w-0 flex-1 truncate font-mono text-xs" title={props.value}>
        {props.value}
      </code>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={m.copy()}
        onClick={() => void copyText(props.value)}
      >
        <CopyIcon />
      </Button>
    </div>
  );
}

function EndpointLabel(props: { readonly children: React.ReactNode }) {
  return <span className="w-24 shrink-0 text-sm text-muted-foreground">{props.children}</span>;
}

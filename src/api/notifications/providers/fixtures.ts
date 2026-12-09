// The alerts the provider tests send.
import type { AlertEvent } from "../message.ts";

export const monitor = { id: "m1", name: "API", url: "https://api.example.com" };

export const down = {
  kind: "status",
  monitor,
  status: "down",
  at: Date.UTC(2026, 11, 8, 12),
  cause: "HTTP 503",
} satisfies AlertEvent;

export const up = { ...down, status: "up", cause: null } satisfies AlertEvent;

// The Web worker's code. It runs only for /rpc/, /auth/* and /ping/* (alchemy.run.ts) and hands
// each request, cookies included, to the private Api worker. The browser stays same-origin: no CORS, and the
// session cookie can be `SameSite=Strict`.
import type { WebEnv } from "../alchemy.run.ts";

export default {
  fetch: (request, env) => env.API.fetch(request),
} satisfies ExportedHandler<WebEnv>;

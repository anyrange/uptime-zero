import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig, lazyPlugins } from "vite-plus";

// Not app code: generated files, CHANGELOG.md (written by `changeset version`) and installed agent
// skills.
const generated = [
  "src/routeTree.gen.ts",
  "src/paraglide/**",
  "migrations/**",
  "CHANGELOG.md",
  ".agents/**",
  ".claude/**",
];

// One config for the toolchain (`vp check`, `vp test`) and the SPA's build, which the Worker serves
// as static assets (src/api/App.ts).

/** The paths the Worker answers rather than the SPA (`runWorkerFirst` in src/api/App.ts). */
const workerPaths = ["/rpc/", "/auth/", "/ping/", "/api/status/", "/api/v1/", "/mcp"];

/** The local Worker under `alchemy dev` (alchemy.run.ts); unset otherwise. */
const appUrl = process.env.APP_URL;
export default defineConfig({
  fmt: { ignorePatterns: generated },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [...cloudflare.ignorePatterns, ...generated],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      // Effect is imported by module namespace (`import * as Effect from "effect/Effect"`).
      "import/no-namespace": "off",
      // Relative times read the clock while rendering; the pages refetch, and so re-render, every
      // minute (`useRefreshEvery`).
      "react/purity": "off",
      // Its fix needs iterator helpers, which the ES2024 lib does not type.
      "quality/no-array-filter-map": "off",
    },
    overrides: [
      // shadcn primitives cast style objects that carry CSS variables, and event targets.
      { files: ["src/components/ui/**"], rules: { "typescript/no-unsafe-type-assertion": "off" } },
      // Async JSX event handlers are fine: mutations resolve to an Exit instead of rejecting.
      {
        files: ["**/*.tsx"],
        rules: {
          "typescript/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
        },
      },
    ],
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // @effect/vitest reads the suite being collected from the runner. Loaded by Node, outside
    // the runner's module graph, it gets a second copy of the runner that has no suite.
    server: { deps: { inline: ["@effect/vitest"] } },
  },
  resolve: { tsconfigPaths: true },
  // `alchemy dev` sets APP_URL to the local Worker (alchemy.run.ts); the dev server forwards the
  // Worker's paths to it, so the app stays same-origin as it is when deployed.
  server: {
    proxy: Object.fromEntries(
      appUrl === undefined
        ? []
        : workerPaths.map((path) => [path, { target: appUrl, changeOrigin: true }]),
    ),
  },
  plugins: lazyPlugins(() => [
    // Compiles messages/en.json into src/paraglide (generated, not committed). Options live in
    // project.inlang/paraglide.config.ts.
    paraglideVitePlugin({ project: "./project.inlang" }),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    viteReact(),
    tailwindcss(),
  ]),
});

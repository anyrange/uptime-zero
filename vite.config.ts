import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

// Not app code: generated files, CHANGELOG.md (release-please), installed agent skills and the
// taste canvases (taste/, see DESIGN.md).
const generated = [
  "src/routeTree.gen.ts",
  "src/paraglide/**",
  "migrations/**",
  ".repos/**",
  "CHANGELOG.md",
  ".agents/**",
  ".claude/**",
  "taste/**",
];

// One config for the toolchain (`vp check`, `vp test`) and the app's build. Alchemy builds the app
// with it too (`Cloudflare.Website.Vite` in alchemy.run.ts), adding its own Cloudflare plugin: do
// not add @cloudflare/vite-plugin here.
export default defineConfig({
  fmt: { ignorePatterns: generated },
  lint: {
    ignorePatterns: generated,
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // @effect/vitest reads the suite being collected from the runner. Loaded by Node, outside
    // the runner's module graph, it gets a second copy of the runner that has no suite.
    server: { deps: { inline: ["@effect/vitest"] } },
  },
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(() => [
    // Compiles messages/en.json into src/paraglide (generated, not committed). Options live in
    // project.inlang/paraglide.config.ts.
    paraglideVitePlugin({ project: "./project.inlang" }),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    viteReact(),
    tailwindcss(),
  ]),
});

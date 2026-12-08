import { defineConfig } from "@inlang/paraglide-js";

// Shared by the Vite plugin and the `paraglide-js compile` CLI (`prepare`, run by `vp install`),
// so dev, build and `vp check` all see the same generated messages.
export default defineConfig({
  outdir: "./src/paraglide",
  emitTsDeclarations: true,
  strategy: ["baseLocale"],
});

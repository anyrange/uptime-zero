import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    ".agents/**",
    ".claude/**",
    ".void/**",
    ".wrangler/**",
    "dist/**",
    "public/app.css",
    "src/routeTree.gen.ts",
    "worker-configuration.d.ts",
  ],
  rules: {
    "oxc/no-accumulating-spread": "error",

    // `instanceof` is how we narrow caught errors and DOM event targets.
    "@nkzw/no-instanceof": "off",
    // Services are imported as namespaces (`import * as monitors`), and shadcn
    // primitives use `import * as React`.
    "import/no-namespace": "off",
    // React Compiler diagnostics; the app does not use the compiler.
    "react/incompatible-library": "off",
    "react/purity": "off",
    "react/set-state-in-effect": "off",
    // Remaining assertions are deliberate and carry a `SAFETY:` comment.
    "typescript/no-unsafe-type-assertion": "off",
    // Reports zod `.catch()` fallbacks as promise chains.
    "unicorn/prefer-top-level-await": "off",
  },
  overrides: [
    {
      // One tsconfig covers Worker and Node code, and the Workers types declare
      // a global `process: any` that shadows @types/node in Node-side files.
      files: ["vite.config.ts", "playwright.config.ts", "e2e/**"],
      rules: {
        "typescript/no-unsafe-assignment": "off",
        "typescript/no-unsafe-call": "off",
        "typescript/no-unsafe-member-access": "off",
      },
    },
    {
      // Tests inspect provider payloads as parsed JSON.
      files: ["test/**"],
      rules: { "typescript/no-unsafe-return": "off" },
    },
    {
      // shadcn primitives keep their upstream shape; Recharts types payloads as `any`.
      files: ["src/components/ui/**"],
      rules: {
        "typescript/no-unsafe-argument": "off",
        "typescript/no-unsafe-assignment": "off",
        "typescript/no-unsafe-member-access": "off",
      },
    },
    {
      // React event handlers may be async; the preset README recommends this.
      files: ["**/*.tsx"],
      rules: {
        "typescript/no-misused-promises": [
          "error",
          { checksVoidReturn: { attributes: false } },
        ],
      },
    },
    {
      // Test helpers stay next to the describe blocks that use them.
      files: ["test/**", "e2e/**"],
      rules: { "unicorn/consistent-function-scoping": "off" },
    },
    {
      // TanStack Router control flow throws `redirect()` and `notFound()`.
      files: ["**/*.{ts,tsx,mts,cts}"],
      rules: {
        "typescript/only-throw-error": [
          "error",
          {
            allow: [
              {
                from: "package",
                package: "@tanstack/router-core",
                name: ["Redirect", "NotFoundError"],
              },
            ],
          },
        ],
      },
    },
  ],
});

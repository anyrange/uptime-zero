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

    // Temporarily off while migrating to @cloudflare/oxlint-config.
    "@nkzw/no-instanceof": "off",
    "import/no-namespace": "off",
    "react/incompatible-library": "off",
    "react/purity": "off",
    "react/set-state-in-effect": "off",
    "typescript/no-unsafe-argument": "off",
    "typescript/no-unsafe-assignment": "off",
    "typescript/no-unsafe-call": "off",
    "typescript/no-unsafe-member-access": "off",
    "typescript/no-unsafe-return": "off",
    "typescript/no-unsafe-type-assertion": "off",
    "unicorn/prefer-top-level-await": "off",
  },
  overrides: [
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

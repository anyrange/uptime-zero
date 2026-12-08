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
    curly: "off",
    eqeqeq: "off",
    "import/consistent-type-specifier-style": "off",
    "import/no-namespace": "off",
    "react/button-has-type": "off",
    "react/display-name": "off",
    "react/incompatible-library": "off",
    "react/no-children-prop": "off",
    "react/purity": "off",
    "react/set-state-in-effect": "off",
    "react/exhaustive-deps": "off",
    "typescript/array-type": "off",
    "typescript/no-import-type-side-effects": "off",
    "typescript/no-misused-promises": "off",
    "typescript/no-non-null-assertion": "off",
    "typescript/no-unnecessary-type-assertion": "off",
    "typescript/no-unsafe-argument": "off",
    "typescript/no-unsafe-assignment": "off",
    "typescript/no-unsafe-call": "off",
    "typescript/no-unsafe-member-access": "off",
    "typescript/no-unsafe-return": "off",
    "typescript/no-unsafe-type-assertion": "off",
    "typescript/use-unknown-in-catch-callback-variable": "off",
    "unicorn/catch-error-name": "off",
    "unicorn/consistent-function-scoping": "off",
    "unicorn/numeric-separators-style": "off",
    "unicorn/prefer-at": "off",
    "unicorn/prefer-string-raw": "off",
    "unicorn/prefer-string-replace-all": "off",
    "unicorn/prefer-top-level-await": "off",
    "unicorn/text-encoding-identifier-case": "off",
  },
  overrides: [
    {
      // Temporarily off while migrating: the preset re-enables it for TS files.
      files: ["**/*.{ts,tsx,mts,cts}"],
      rules: { "typescript/only-throw-error": "off" },
    },
  ],
});

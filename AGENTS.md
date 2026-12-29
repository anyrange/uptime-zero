# uptime-zero

An uptime monitor that runs on the Cloudflare free plan. One package holds both halves:

- `src/api/` – the server (Effect), all in the app's one Worker (`src/api/App.ts`): Effect RPC at
  `/rpc/`, sign-in routes at `/auth/*`, the public and token endpoints, and the crons that run
  checks.
- `src/routes/`, `src/components/`, `src/lib/` – the React SPA (TanStack Router), built by Vite and
  served as the same Worker's static assets.
- `src/contracts/` – schemas and the RPC group shared by both. The only code both sides import.
- `alchemy.run.ts` – the stack. `docs/architecture.md` explains how it fits together.

## Coding preferences (General)

- Keep things simple. Channel "yagni" energy unless told otherwise.
- Keep components modular and concerns clearly separated.
- Take advantage of type safety.
- Treat the prompt as the specification. Verify assumptions against the repository.
- Use established project dependencies before writing custom code or adding packages.
- Make durable architectural decisions. Do not add a temporary path that is intended to be replaced later.
- Comment intent, constraints, and non-obvious behavior. Keep comments in sync with the code.
- Be careful with destructive actions that are not explicitly requested by the user.
- Don't be scared to propose bold ideas if they can meaningfully benefit our work.
- Do not preserve backward compatibility unless the task requires it. Remove obsolete paths instead of adding compatibility layers, fallbacks, or migrations.
- Do not create endless smoke tests and "regression tests" for feature deletions. Tests should be focused.

## Coding preferences (TypeScript focused)

- `any` is the enemy, inferred types are our friend. Our systems should adapt to changes, instead of requiring changes everywhere.
- Avoid one-line functions that are just casting wrappers.
- Import app code through `#/…` (package `imports`), with the file extension.

## Coding preferences (Backend focused)

- The server is Effect 4 on [Alchemy](https://alchemy.run) 2. For Effect idioms, read its installed source in `node_modules/effect/src`. Alchemy's docs: https://alchemy.run/llms.txt.
- `src/api/App.ts` is the composition root. Its outer `Effect.gen` runs at deploy time and declares bindings, secrets (`Config.Redacted`) and crons; `fetch` and the cron handlers run per event, so layers they use are built per event.
- Each feature is a `Context.Service` in `src/api/<feature>/` with a `layer`; operations use `Effect.fn("Service.op")`. Expected failures are `Schema.TaggedError`s declared in `src/contracts/` and listed on the RPC; anything else dies and is logged.
- New procedures go in `src/contracts/rpc.ts` (admin ones in `AdminRpcs`, which carries the `Authorization` middleware) and are handled in `src/api/rpc.ts`.
- Tables live in `src/api/persistence/schema.ts`. Alchemy generates migrations into `migrations/` from it on `vp run dev` / `vp run deploy`. Do not hand-write migration SQL.
- D1 has no interactive transactions: writes that must commit together go through `batch` (`src/api/persistence/Database.ts`).
- Mind the free plan: 50 subrequests and 10 ms CPU per invocation, 5 cron triggers.
- For Workers pitfalls (caching, retries, body limits, MCP), check the matching pattern in https://github.com/coreplanelabs/cloudflare-patterns.
- Test pure rules and services with `@effect/vitest` (`it.effect`) next to the code, as `*.test.ts`.

## Coding preferences (Frontend focused)

- Read data through the atoms in `src/lib/rpc.ts` (`AtomRpc`). Mutations pass `reactivityKeys: monitorKeys` so the queries they affect refetch. Render results through `ResultView`, which also sends an `Unauthorized` session to `/login`.
- Follow `DESIGN.md` (tokens, type, layout, signature elements).
- Follow shadcn principles. Prefer adapting the local UI kit over one-off bespoke styling.
- Keep `src/components/ui/*` for shadcn primitives and direct extensions. Use `shadcn add` before creating a primitive manually, import primitives directly, and do not re-export them through app helpers.
- Prefer compound components, compose visible content as children instead of passing JSX, labels, icons, or content through props.
- Do not create useless wrappers around base primitives like `Card` - reuse base primitives unless it's required.
- Do not create catch-all helper buckets. If a component is shared, give it a specific top-level home under `src/components`.
- Keep the visual hierarchy restrained: use sentence case, avoid decorative gradients, and prefer layout, spacing, and separators over excessive or nested cards.
- Use shadcn `Field` primitives for form layout.
- Keep navigation at the call site: compose TanStack `Link` through a primitive's `render` prop; do not pass routes into presentational components.
- Use the shared loading and error components, use shadcn empty-state primitives directly.
- Do not create fake, decorative, or non-working controls unless asked.
- Do not use uppercase section or metric titles.
- Put non-visual formatting and grouping helpers in `src/lib/*`.
- All app messages must go through Paraglide i18n (`messages/en.json` and `m.*`). Do not ship hard-coded user-facing strings in React components or frontend formatting helpers. Use Paraglide plural messages for counts; do not hand-roll English pluralization.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

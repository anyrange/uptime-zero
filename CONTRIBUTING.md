# Contributing

Small, focused fixes are the most likely to be merged. For a feature, open an issue first so we can
agree on the shape before you build it. [AGENTS.md](AGENTS.md) has the codebase conventions and
[DESIGN.md](DESIGN.md) the design system.

## Development

You need Node.js 24+, [Vite+](https://viteplus.dev) and a Cloudflare account signed in with
Alchemy (Alchemy keeps its state in your account, also during development).

```sh
vp install
pnpm exec alchemy profile create default
pnpm exec alchemy profile edit --add Cloudflare  # once, to sign in to Cloudflare
cp .env.example .env                      # then set ADMIN_PASSWORD
vp run dev                                # alchemy dev: local workerd and D1, live reload
```

`vp run dev` runs the whole stack. `vp dev` runs only the Vite dev server for the SPA, without the
API, so it is of little use on its own.

Before you push:

```sh
vp check   # format, lint, type check
vp test
vp build
```

## Releases

Releases use [Changesets](https://github.com/changesets/changesets).

- A change a user would notice comes with a changeset: run `vp exec changeset`, pick `patch`,
  `minor` or `major`, and write one line for users. Commit it with the change.
- To release, on an up-to-date `main`:

  ```sh
  vp exec changeset version   # bump package.json, write CHANGELOG.md
  vp check --fix
  version=$(jq -r .version package.json)
  git commit -am "chore: release $version"
  git tag "v$version"
  git push origin main "v$version"
  ```

  The tag publishes a GitHub release with that version's changelog
  (`.github/workflows/release.yml`). Nothing deploys from here: each install updates with
  `vp run deploy` ([docs/self-hosting.md](docs/self-hosting.md)).

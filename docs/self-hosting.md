# Self-hosting

Uptime Zero deploys to your own Cloudflare account and fits the free plan: two Workers, one D1
database and one cron trigger. [architecture.md](architecture.md) explains how they fit together.

## Deploy

You need Node.js 24+, [Vite+](https://viteplus.dev) and a Cloudflare account.

```sh
git clone https://github.com/anyrange/uptime-zero.git && cd uptime-zero
vp install
pnpm exec alchemy profile create default
pnpm exec alchemy profile edit --add Cloudflare  # sign in to the Cloudflare account to deploy to
cp .env.example .env                      # set ADMIN_PASSWORD, and DOMAIN if you have one
vp run deploy --stage prod
```

The output prints the site URL. Sign in at `/login` with `ADMIN_PASSWORD`; the public status page
is at `/status`.

- **`ADMIN_PASSWORD`** is the admin's password. It is bound to the API worker as a secret. Once
  deployed, Settings can also let a Cloudflare Access application sign you in
  ([architecture](architecture.md#cloudflare-access)); the password keeps working.
- **`DOMAIN`** (optional) serves the site on your own hostname, such as `status.example.com`. Its
  zone must be in the same Cloudflare account. Without it the site is on `workers.dev`.
- **`WORKER_NAME`** (optional) names the site's Worker, which sets its `workers.dev` hostname:
  `WORKER_NAME=uptime` serves it at `uptime.<account-subdomain>.workers.dev`.
- **`--stage`** names the deployment. Use the same stage every time you deploy the same install;
  another stage is a separate copy with its own database.

Alchemy keeps the deployment's state in your Cloudflare account, so you can deploy from any
machine signed in to it.

## Update

Pull the latest `main` (or a [release](https://github.com/anyrange/uptime-zero/releases)) and
deploy again with the same stage:

```sh
git pull && vp install && vp run deploy --stage prod
```

Database migrations run as part of the deploy.

## Move monitors between installs

Settings → Data exports every monitor as JSON, without its history, and imports such a file into
another install.

## Remove

```sh
vp run destroy --stage prod
```

This deletes everything the stage created, including the database and its history.

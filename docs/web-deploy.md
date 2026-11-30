# Deploying the browser/PWA version (mybooksort.wkim.dev)

The web version is a static site built by `npm run build:web` into `dist-web/`. It is served by
Vercel. **The address `mybooksort.wkim.dev` must never change**: a browser keeps each site's data
under its address, so a new address would show an empty library to everyone who already uses it.

## How a release reaches the site

1. `npm run bump -- X.Y.Z`, commit, push, then tag: `git tag vX.Y.Z && git push origin vX.Y.Z`.
2. The `release.yml` workflow builds the apps; `web-release.yml` tests and builds the web version
   and moves the `release` branch to the tagged commit.
3. Vercel (Production Branch = `release`) deploys it to https://mybooksort.wkim.dev.
4. Pushes to other branches (and pull requests) only create Vercel *preview* deployments, which have
   their own address and therefore their own, separate browser storage.

## One-time Vercel setup

1. Vercel dashboard → **Add New… → Project** → import `williamEKim/mybook-sort`.
2. Framework preset **Other**; leave the commands empty (they come from `vercel.json`:
   `npm ci`, `npm run build:web`, output `dist-web`). No environment variables are needed.
3. **Settings → Git → Production Branch:** `release`. (The branch is created by the first tag push
   after `web-release.yml` is in the repository; until then create it once with
   `git push origin main:release`.)
4. **Settings → Domains:** add `mybooksort.wkim.dev`. The domain `wkim.dev` is already managed in the
   same Vercel account, so Vercel creates the DNS record itself and issues the HTTPS certificate.
5. Open the site, check `https://mybooksort.wkim.dev/manifest.webmanifest` and that the page loads.

## What the repository provides

- `vercel.json`: build settings and response headers (strict Content-Security-Policy that allows
  no outside connections, `nosniff`, no referrer, cache rules so `sw.js` and the manifest are always
  revalidated while `/assets/*` is cached for a year).
- `scripts/check-web-build.mjs`: run in CI and before deploying; fails if the manifest, icons,
  service worker precache list or CSP-incompatible inline scripts are wrong.

## Checking a deployment on an iPhone

Use the preview URL of a branch first (Vercel shows it on the commit), then the real address after
tagging. Test on the real device: Add to Home Screen, open from the icon, add a record, switch to
airplane mode and reopen, force-quit and reopen, export and import a CSV.

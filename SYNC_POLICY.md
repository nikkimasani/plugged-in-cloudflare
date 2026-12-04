# Shared-code synchronization policy

The canonical shared application source is `nikkimasani/plugged-in` on `main`. This repository is the Cloudflare deployment copy.

## What syncs automatically

Every source-owned application path at the Vercel repository root is mirrored here on each canonical-source update. That includes the browser app and the `api/` + `lib/` sources (kept for reference; the Cloudflare copy proxies /api to Vercel).

## What is deliberately protected

The sync script will never overwrite these Cloudflare-owned paths:

- `functions/` — Cloudflare Pages route adapters and native Cloudflare handlers
- `wrangler.jsonc` — Cloudflare deployment settings
- `scripts/` — including the Cloudflare build and sync scripts
- `.github/` — Cloudflare workflows stay local to this repository

It also excludes the Vercel-only `vercel.json`, so the Vercel deployment configuration stays canonical in the original repository without being treated as shared app code.

## One-time setup

Create a fine-grained GitHub token that can read and write repository contents for both Plugged In repositories. Save the same token as the `SYNC_REPO_TOKEN` Actions secret in both repositories.

After that, every push to the Vercel repository's `main` branch dispatches this repository's sync workflow. The workflow uses an isolated checkout, mirrors only the allowed paths, and commits only if shared files changed.

The Cloudflare copy has one Cloudflare-native file, `functions/api/[[route]].js`, which proxies every `/api/*` call to the Vercel deployment. The AI, storage and cron live there only, so there is one backend and one set of secrets.

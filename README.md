# Plugged In

Nikki's personal news briefing. Every morning it reads the news and the newsletters she subscribes to, rewrites each story in plain, quick language with one level-up vocabulary word, and voices it so she can listen on the drive to work. A live wire keeps her posted through the day.

## Live

| Deployment | URL | Repo |
|---|---|---|
| Vercel (canonical source) | https://plugged-in-six.vercel.app | [plugged-in](https://github.com/nikkimasani/plugged-in) |
| Cloudflare Pages | https://plugged-in-cloudflare.pages.dev | [plugged-in-cloudflare](https://github.com/nikkimasani/plugged-in-cloudflare) |

## Features

- **Morning briefing**, built at 3:00 AM Houston time. Stories that break by 4:45 AM are added at the end. About 14 stories and 30 minutes, covering top news, politics, Houston, tech & AI, money, pop culture and sports.
- **Listen mode** made for the car: the whole briefing is one continuous audio file with chapter markers, so it keeps playing with the screen locked or through CarPlay or Bluetooth. Steering-wheel *next* skips a story. *Previous* replays the current story, or goes back one if you press it in the first 4 seconds. Today's audio is saved on the phone so the drive doesn't depend on signal.
- **Show format**: original theme music and chimes, two hosts (Maya and Theo) trading stories, a cold open, a Lightning Round of quick hits, and a level-up word game to sign off.
- **Read mode**: a photo-led home screen (section bubbles, a swipeable top-stories carousel, "More for you" rows), a focused reading view with text size, light/sepia/dark themes and serif/sans, plus "Lost me?" plain-language versions and sources.
- **Saved**: bookmark any story to read later; it stays after the day's show changes.
- **Skim**: stories as swipeable full-screen cards.
- **Level-up words**: one per story, highlighted in context, collected in a Words tab with a quiz.
- **Live wire**: an all-day feed, rebuilt every 15 minutes, with "since you last checked" and listen-to-any-item.
- Installable PWA.

## How it works

| Path | What it does |
|---|---|
| `index.html`, `app.js`, `app.css` | App shell and UI |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA, offline shell, offline audio with byte ranges for iOS |
| `api/[route].js` | Single Vercel function that routes `/api/*` to `lib/handlers/` |
| `lib/sources.js` | Every feed, by section. Newsletters use their public web feeds |
| `lib/feeds.js` | RSS/Atom fetch and parse, dedupe, article text extraction |
| `lib/briefing.js` | Plan → write → voice pipeline, plus the morning top-up |
| `lib/ai.js` | Vercel AI Gateway: `google/gemini-2.5-flash` for writing; Fish Audio S3 Pro voices (Laura as Maya, Adrian as Theo), free endpoint first, then the regular endpoint, then OpenAI TTS |
| `lib/store.js` | Vercel Blob storage for briefings, live snapshots and audio |

API: `GET /api/briefing`, `POST /api/build` (cron uses GET with `CRON_SECRET`), `GET /api/live`, `POST /api/speak`, `GET /api/sources` (feed health), `GET /api/health`.

## Environment

| Variable | Used for |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (set automatically when the store is connected) |
| `CRON_SECRET` | Authenticates the 3:00 AM and 4:45 AM cron builds |
| `AI_GATEWAY_API_KEY` | Optional. On Vercel the function's OIDC token is used instead |
| `PLUGGED_VOICE`, `PLUGGED_TEXT_MODEL` | Optional overrides |

## Cost

Fish Audio S3 Pro is listed at no cost on AI Gateway, so a daily show costs a few cents (story writing only). Audio older than 7 days is deleted automatically. Rebuilds from the app are limited to one every 45 minutes.

## Keeping the two copies in sync

This repo is the canonical source, the same setup as WTM. Each push to `main` dispatches a sync that mirrors the shared app files into `plugged-in-cloudflare`. Cloudflare-only paths (`functions/`, `scripts/`, `wrangler.jsonc`, `.github/`) are never overwritten. The Cloudflare copy serves the same app and proxies `/api/*` to the Vercel deployment, so there is one backend and one set of secrets. The sync needs a `SYNC_REPO_TOKEN` Actions secret in both repos.

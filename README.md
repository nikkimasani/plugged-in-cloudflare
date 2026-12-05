# Plugged In

Nikki's personal news briefing. Every night it reads the news and the newsletters she follows, rewrites each story in plain, quick language with one level-up vocabulary word, and turns it into a two-host morning show she can listen to on the drive to work. A live feed keeps her posted through the day.

## Live

| Deployment | URL | Repo |
|---|---|---|
| Vercel (canonical source, runs the backend) | https://plugged-in-six.vercel.app | [plugged-in](https://github.com/nikkimasani/plugged-in) |
| Cloudflare Pages (same app, proxies `/api/*` to Vercel) | https://plugged-in-cloudflare.pages.dev | [plugged-in-cloudflare](https://github.com/nikkimasani/plugged-in-cloudflare) |

Both are listed as cards in Nikki's Toolbox.

## Features

- **Morning show**, built at 2:15 AM Houston time (3:15 AM during daylight saving time). Stories that break by 4:45 AM (5:45 AM in daylight saving time) are added at the end. 10, 14, 18 or 22 stories, set in Settings; 18 stories run about 30 minutes, which fits the 30–45 minute drive.
- **Show format**: original theme music and chimes; two hosts, Maya (warm lead) and Theo (dry co-host), trading stories with handoffs; a cold open that says Nikki's name once; a Lightning Round of quick hits; and a level-up word game to sign off. Stories are narrated in full, with no spoken recap.
- **Voices**: Fish Audio S3 Pro through Vercel AI Gateway. Laura voices Maya and Adrian voices Theo. If Fish fails, the show falls back to OpenAI voices so it still gets built.
- **Listen mode** made for the car: the whole show is one continuous MP3 with chapter markers, so it keeps playing with the screen locked, and works over CarPlay and Bluetooth. Steering-wheel *next* skips a story. *Previous* replays the current story, or goes back one if pressed in its first 4 seconds. Today's audio is saved on the phone so the drive doesn't depend on signal.
- **Read mode**: a photo-led home screen (section bubbles, a swipeable top-stories carousel, "More for you" rows). Each article has a quick summary, **The rundown** (4–6 detailed bullets, for reading only), "Lost me? Say it simpler", the full story, why it matters, the level-up word and sources. Text size, light/sepia/dark themes and serif/sans are under **Aa**.
- **Saved**: bookmark any story to read later; it stays after the day's show changes.
- **Skim**: stories as swipeable full-screen cards.
- **Level-up words**: one per story, highlighted in context, collected in the Words tab with a quiz.
- **Live feed**: an all-day feed, refreshed at most every 15 minutes, with photos, "since you last checked", and listen-to-any-item in Maya's voice.
- Installable PWA with an offline app shell and offline audio.

## How it works

Nightly pipeline (`lib/briefing.js`): fetch feeds → plan the rundown (one AI call) → write stories in batches of 5 → write the cold open, Lightning Round and sign-off → voice every segment (paced to the free tier's 5 requests a minute) → join the clips and theme music into one MP3 with chapters → save to Blob storage. A full build takes about 6–7 minutes.

| Path | What it does |
|---|---|
| `index.html`, `app.js`, `app.css` | App shell and UI (Schibsted Grotesk for the UI, Newsreader for reading) |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA, offline shell, offline audio with byte ranges for iOS |
| `api/[route].js` | Single Vercel function that routes `/api/*` to `lib/handlers/` |
| `lib/sources.js` | Every feed, by section. Newsletters (Morning Brew, The Rundown AI, Lenny's Newsletter, Tech Scoop) use their public web feeds; Houston Chronicle comes through Google News |
| `lib/feeds.js` | RSS/Atom fetch and parse, dedupe, article text extraction, story photos (feed images, then the article's share image) |
| `lib/briefing.js` | Plan → write → voice → join pipeline, plus the morning top-up |
| `lib/ai.js` | Vercel AI Gateway: `google/gemini-2.5-flash` for writing; Fish Audio S3 Pro voices (free endpoint, then the regular endpoint, then OpenAI TTS); per-model pacing and retries |
| `lib/mp3.js` | Joins MP3 clips into one constant-bitrate file and works out chapter times |
| `lib/store.js` | Vercel Blob storage for briefings, live snapshots and audio; deletes old audio |
| `assets/sound/` | Original theme music, pre-rendered at every sample rate and bitrate the voices can return |

### API

| Route | Access | What it does |
|---|---|---|
| `GET /api/briefing[?date=YYYY-MM-DD]` | open | Today's show (or the latest one) |
| `POST /api/build` | open, one rebuild every 45 minutes | "Build now" in Settings |
| `GET /api/build?mode=full\|topup` | `CRON_SECRET` | Nightly build and morning top-up (Vercel Cron) |
| `GET /api/live[?refresh=1]` | open | Live feed |
| `POST /api/speak` | open | Audio for a live-feed item (cached) |
| `GET/POST /api/prefs` | open | Stories per show |
| `GET /api/sources` | open | How many items each feed returned |
| `GET /api/health[?tts=1&key=…]` | open (`tts` needs the key) | Config check; `tts=1` tests every voice |
| `GET /api/images?key=…` | `CRON_SECRET` | Fills in missing photos without rebuilding |
| `GET /api/audition?key=…[&model=…&voices=…&text=…]` | `CRON_SECRET` | Sample clips for comparing voices |

## Environment

| Variable | Used for |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (set automatically when the store is connected) |
| `CRON_SECRET` | Authenticates cron builds and the admin routes |
| `AI_GATEWAY_API_KEY` | Optional. On Vercel the function's OIDC token is used instead |
| `PLUGGED_TEXT_MODEL` | Optional writing-model override |
| `PLUGGED_TTS_GAP_MS` | Optional. Spacing between voice requests per model (default 12500 ms, which fits 5 a minute) |

## Cost

Fish Audio S3 Pro and Gemini 2.5 Flash writing on the AI Gateway come to a few cents a day. Show audio older than 7 days, live-feed clips older than 3 days and voice auditions are deleted after each build. Rebuilds from the app are limited to one every 45 minutes.

## Deploying

The Vercel project isn't connected to the GitHub repo yet, so each push needs a manual production deployment (or connect it once under Vercel → Project → Settings → Git). Pushes do reach Cloudflare automatically; see below.

## Keeping the two copies in sync

This repo is the canonical source, the same setup as WTM. Each push to `main` runs `dispatch-cloudflare-sync.yml`, which mirrors the shared app files into `plugged-in-cloudflare` and deploys it with Wrangler. Cloudflare-only paths (`functions/`, `scripts/`, `wrangler.jsonc`, `.github/`, `SYNC_POLICY.md`) are never overwritten. The Cloudflare copy serves the same app and proxies `/api/*` to the Vercel deployment, so there is one backend and one set of secrets.

Secrets: `SYNC_REPO_TOKEN` in both repos; `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the Cloudflare repo.

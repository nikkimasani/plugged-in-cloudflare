# Plugged In

Nikki's personal news briefing. Every night it reads the news and the newsletters she follows, rewrites each story in plain, quick language with one level-up vocabulary word, and turns it into a two-host morning show she can listen to on the drive to work. A live feed keeps her posted through the day.

## Live

| Deployment | URL | Repo |
|---|---|---|
| Vercel (canonical source, runs the backend) | https://plugged-in-six.vercel.app | [plugged-in](https://github.com/nikkimasani/plugged-in) |
| Cloudflare Pages (same app, proxies `/api/*` to Vercel) | https://plugged-in-cloudflare.pages.dev | [plugged-in-cloudflare](https://github.com/nikkimasani/plugged-in-cloudflare) |

Both are listed as cards in Nikki's Toolbox.

## Features

- **Morning show**, built at 2:15 AM Houston time (3:15 AM during daylight saving time), with a watchdog at 3:40 AM (4:40 AM). Stories that break by 4:45 AM (5:45 AM in daylight saving time) are added at the end. 10, 14, 18 or 22 stories, set in Settings; 18 stories run about 30 minutes, which fits the 30–45 minute drive.
- **Show format**: original theme music and chimes; two hosts, Maya (warm lead) and Theo (dry co-host), trading stories with handoffs; a cold open that says Nikki's name once; a **drive segment** (weather at 6:30 AM at her destination downtown from Open-Meteo, plus how the afternoon looks, National Weather Service alerts for Harris County, and an overnight road closure if one is clearly current); a Lightning Round of quick hits; and a level-up word game to sign off. Stories are narrated in full, with no spoken recap.
- **Voices**: Fish Audio S3 Pro through Vercel AI Gateway. Laura voices Maya and Adrian voices Theo. Automatic audio uses the free endpoint. Written briefings are available if speech synthesis fails.
- **Grouped by section**: stories play in blocks (top news, Houston, politics, money, tech, pop culture, sports), and the first story of each block opens with a short spoken transition. The sign-off is told the real next show day (tomorrow, or Monday when weekend shows are off).
- **Commute** (weekdays): the overnight show uses a TomTom forecast for a 6:30 AM Houston departure. The departure job checks live traffic at 6:15, 6:20, 6:25 and 6:30 local time, updates the private drive audio once per morning, and sends a traffic alert when warranted. The Drive card and Car Mode label the time and source of their estimates. Home and work addresses use the private `COMMUTE_FROM` and `COMMUTE_TO` variables. Set `COMMUTE_AVOID_TOLLS=true` when the usual trip avoids toll lanes. Without TomTom, the show reports weather and traffic availability.
- **Morning alerts for the drive**: `/api/morning` runs every 20 minutes early each morning. Harris County weather warnings (flood, tornado, severe storm, freeze…) push once each. Between 5:30 and 6:20 AM on weekdays, a drive 8+ minutes slower than usual, or a serious incident on the route, pushes once with how much earlier to leave.
- **Drive-home show**: on weekdays the build starts ahead of the earliest departure. The initial forecast uses the usual leave time in Settings. Live checks run every 15 minutes from 2:45 through 6:00 PM Houston time. The show refreshes its recorded traffic around the hour during the window, sooner if the ETA moves by at least eight minutes or closure status changes. Traffic alerts retry after clear readings or failures and stop after successful delivery. The Drive card and Car Mode provide a fresh estimate while open, and the private podcast feed carries the recorded episode.
- **Weekend edition**: Saturday and Sunday shows are lighter (10 stories, more pop culture, sports and things to do, weekend weather instead of the commute). Settings can make weekends the same as weekdays, or turn them off.
- **Your mix**: opening, saving and finishing stories nudge a section up; skipping in the first third nudges it down. Scores fade 5% a day, sync to the server, and the overnight editor gives her favorite sections an extra story and keeps skipped ones to one strong story. Reset in Settings.
- **Listen mode** made for the car: the whole show is one continuous MP3 with chapter markers, so it keeps playing with the screen locked, and works over CarPlay and Bluetooth. Steering-wheel *next* skips a story. *Previous* replays the current story, or goes back one if pressed in its first 4 seconds. Today's audio is saved on the phone so the drive doesn't depend on signal. **Pick up where you left off**: if she stops partway, the drive card resumes from that spot (with Start over).
- **In the car**: three ways, all from the same show.
  - *CarPlay Now Playing* (the web app): each story's title, section, host, "3 of 18", and its photo or section artwork; the progress bar covers the current story; steering-wheel next/previous skip stories.
  - *Apple Podcasts* (the full CarPlay app): a private feed at `/api/podcast?k=…` (Settings → Listen in the car → Add to Apple Podcasts). Each day's episode downloads on its own, and the MP3 carries ID3 chapters (one per story, with its photo), so the car screen lists every story to tap. Works with Siri and offline.
  - *Car mode* in the app: a black full-screen player with 96–132 px buttons for a phone mount, keeps the screen awake, landscape layout included.
- **Public edition, Plugged In Houston** (for Spotify and other podcast apps): built after each show from the same stories, at `/api/show`. It has a generic intro and sign-off (no name), and leaves out the drive segment, the Lightning Round, the word game, anything sourced from newsletters, and outlet photos. Every story's sources are credited in the episode notes, and the notes say the hosts are AI voices. Public audio is kept for 45 days. `PODCAST_EMAIL` sets the owner email shown in the feed (default nikkimasani@gmail.com). `GET /api/build?mode=public&key=…` rebuilds only the public edition.
- **Ticker**: live scores from ESPN's public scoreboards (Houston teams first: Texans, Rockets, Astros, Dynamo, Cougars, Rice, TSU, HCU; then live and ranked games) and the latest headlines, scrolling under the Today header (tap to pause; static for reduced motion). `/api/ticker`, cached for a minute. The show adds a spoken **Houston scoreboard** after the sports block when Houston teams played.
- **Play** (tab, and on the drive): a daily **riddle** (asked in the cold open, answered in the sign-off), **trivia** (five fun general-knowledge questions a day, never repeated; three on air with a ticking think pause before each answer), and a **mystery**: on weekdays a five-day case (one chapter a day with a clue, suspects and an accusation in the app, reveal on Friday; stored in `games/case-current.json`), on weekends a two-minute mystery with suspects' statements, numbered clues and a think pause before the reveal. Mysteries are written solution-first by `google/gemini-2.5-pro`, then a second pass must solve them from the text alone (no outside facts, no single-clue giveaways) before they air; the last attempt's check is saved in `games/minute-debug.json`. Pauses use an original ticking "think" bed and the mystery an original suspense cue, so each game stays one chapter.
- **Start your day** (Today tab, and a short "Morning spark" segment right after the drive): a quote of the day with depth (writers, poets, philosophers; real and attributed, with its source), a fun fact, an original poem written for the show, and a book pick chosen for her taste: `lib/bookshelf.js` lists her Book Nook books and taste: about three days a week the pick is one she owns but hasn't finished ("From your Book Nook"), the other days a new suggestion she doesn't own, and with `GOODREADS_USER_ID` set it also reads her public Goodreads shelves. Each weekday has a light theme (Monday motivation, Wonder Wednesday, Throwback Thursday, Fun Friday…). Quotes, facts and books don't repeat (`games/spark-past.json`).
- **Joke opener**: Maya opens with a real, proven joke: about 18 candidates each morning from icanhazdadjoke.com and JokeAPI (safe mode), and the stronger model picks the funniest (or a well-known classic if none land); never repeated (`games/jokes-past.json`); it's also the Joke of the day card in Play. The Daily Joke Drop newsletter is no longer used.
- **Host handoffs**: stories open with the news. An optional bridge uses the actual outgoing and incoming scripts after the playback order is set. Serious topics and inserted segments get clean breaks. Music drops out between a voiced bridge and the next story.
- **Sports**: stories from ESPN (all leagues), CBS Sports and Google News; the ticker covers NFL, NBA, MLB, NHL, WNBA, MLS, Premier League, Champions League and ranked college games; the spoken scoreboard does Houston first, then the biggest results around the leagues.
- **Reddit front page (dormant)**: Reddit blocks unauthenticated requests from cloud servers, Google Apps Script, RSS.app and iOS Shortcuts, and new API apps need Reddit's approval (since Nov 2025). Once approved, set `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` in Vercel and the Reddit section of Trending turns on (it stays hidden while empty). `/api/reddit` and tools/reddit-addon.gs remain for reference.
- **Trending tab**: Bluesky trending topics (top post and top reply each) and the Reddit front page, plus a button to hear the spoken rundown.
- **Alexa**: `GET /api/alexa?k=TOKEN` is an Alexa Flash Briefing feed of the newest show (token is the same as the private podcast feed; `/api/podcast?info=1` shows both).
- **What the internet's talking about**: after the stories (morning and drive home), Theo and Maya run through the top three Bluesky trends and Reddit front-page posts (no politics, tragedies or crude stuff). `GET /api/build?mode=buzz&key=…` adds it to today's show.
- **Standards pass**: after the stories are written, a stronger model (`google/gemini-2.5-pro`) checks every script and rewrites any that break the tone rules (no sympathy framing for offenders, no quips on serious news, no opinions). `GET /api/build?mode=retone&key=…` runs it on today's show.
- **Five letters**: a daily five-letter word puzzle (six tries, on-screen keyboard, hint, word list in `words5.json`). **Two truths and a lie**: a daily topic with three statements, read in the sign-off; tap the lie in Play to see the answer. The joke punchline and riddle answer stay hidden behind Reveal/Hide toggles.
- **After-work idea** (drive-home show): a happy hour pick from `lib/happyhours.js` (spots near the office plus current deals from CultureMap's fall 2026 roundup), suggested in the sign-off and shown on Today.
- **Reddit**: a "Trending on Reddit" list on Today and Reddit posts as story sources. Reddit blocks anonymous server requests and no longer lets new accounts create API apps, so it comes from Reddit's own trending email (Reddit's Daily Digest and Breaking news emails from noreply@redditmail.com; chat, reply, follower and account emails are skipped) through the Gmail script, split into posts like any newsletter. If Reddit API keys ever become available, `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` switch on the direct front page and r/houston instead.
- **Trending on social** (Today tab): Bluesky's trending topics, the most-liked post on each and its most-liked reply, picked and kept work-safe by an editor pass (`lib/social.js`, refreshed with the live feed). X/Twitter has no free API, so Bluesky stands in for trending tweets.
- **Read mode**: a photo-led home screen (section bubbles, a swipeable top-stories carousel, "More for you" rows). Each article has a quick summary, **The rundown** (4–6 detailed bullets, for reading only), "Lost me? Say it simpler", the full story, why it matters, the level-up word and sources. Text size, light/sepia/dark themes and serif/sans are under **Aa**.
- **Saved**: bookmark any story to read later; it stays after the day's show changes.
- **Skim**: stories as swipeable full-screen cards.
- **Level-up words**: one per story, highlighted in context, collected in the Words tab. **Spaced practice**: a right answer brings a word back after 1, 3, 7, 14, then 30 days; a miss brings it back in 10 minutes. Due words come first, and each word shows its strength.
- **Live feed**: an all-day feed, refreshed at most every 15 minutes, with publisher excerpts, photos, "since you last checked", and listen-to-any-item in Maya's voice.
- **Gmail newsletters**: a Google Apps Script in Nikki's own account (`tools/gmail-newsletters.gs`) sends Morning Brew, The Rundown AI, The AI Report, Lenny's Newsletter, Tech Scoop, theSkimm, The New York Times (The Morning, Today's Headlines, breaking news), The Daily Brief, Your Plot Digest, EMS Now News, The Athletic, Fan Recap (Texans and Rockets), The Scene, 1440 Daily Digest, The Tech Buzz, Bay Area Times and The Substack Post to the app at 1 AM and 2 PM. The Daily Joke Drop's joke opens the show instead of becoming a story. Each email is split into its separate stories (one AI call per three emails, cached per email in `newsletters/split-DATE.json`, run in the background as emails arrive), and the story picker always sees every newsletter story, so about half of each show comes from them; those stories are tagged "From your inbox". Those replace the same outlets' public feeds; the public feeds stay as a backup.
- **Morning alerts**: web push to the installed app, only when something is wrong: the build failed, used backup voices, or the 3:40 AM watchdog found no show (it then rebuilds it).
- **Passcode**: changing settings, rebuilding, push setup and forced live refreshes need the passcode, entered once per phone. Live-item audio is open, capped at 40 new clips a day for phones without the passcode. Reading the show and the live feed stays open.
- Installable PWA with an offline app shell and offline audio.

- **Evening rundown**: current, source-backed developments get a second editorial check before they are voiced. Repeated or unsupported stories are dropped. The evening show leads with its two highest-priority non-sports developments when available, then groups the remaining stories by beat. Reviewed stories include why the development matters today. Sports keeps one slot.
- **Live traffic unlock**: the Drive card, Leaving now and Car Mode can open the passcode dialog and retry the traffic check after unlock.
- **Commute history estimates**: after three similar recent departure times in the same direction, the app displays an observed door-to-door range next to the current estimate. Logged trips stay on the device.
- **Car Mode show switch**: a switch appears when the other show is available. Each episode keeps a separate playback position.
- **Leaving now and commute history**: the Drive card and Car Mode pull a current route estimate and up to two news updates. In Commute tracker, compare the toll options, set a parking and walking buffer, and tap Start trip and I’ve arrived. Trip records stay on the current device.
- **Short editions and sports spoilers**: choose five minutes, fifteen minutes, or the full show. Short editions prioritize important unheard stories and have their own opening and sign-off. The sports spoiler setting is per device and skips results in app playback. Upcoming games remain visible. Existing podcast audio follows the published episode.
- **Story updates and corrections**: the drive-home edition can follow up on a morning story when fresh source text supports a development. The reader identifies the earlier story, accepts listening feedback, and can suggest a correction with a quoted source. Saving a correction shows it in the reader on this device.

## How it works

Nightly pipeline (`lib/briefing.js`): fetch feeds and Gmail newsletters → plan the rundown (one AI call, nudged by her mix and the weekend rules) while fetching drive conditions → write stories in batches of 5 → write the cold open, drive segment, Lightning Round and sign-off → voice every segment (paced to the free tier's 5 requests a minute) → join the clips and theme music into one MP3 with chapters → save to Blob storage. A full build takes about 6–7 minutes.

| Path | What it does |
|---|---|
| `index.html`, `app.js`, `app.css` | App shell and UI (Schibsted Grotesk for the UI, Newsreader for reading) |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA, offline shell, offline audio with byte ranges for iOS |
| `api/[route].js` | Single Vercel function that routes `/api/*` to `lib/handlers/` |
| `lib/sources.js` | Every feed, by section. Newsletters (Morning Brew, The Rundown AI, Lenny's Newsletter, Tech Scoop) use their public web feeds; Houston Chronicle comes through Google News |
| `lib/feeds.js` | RSS/Atom fetch and parse, dedupe, article text extraction, story photos (feed images, then the article's share image) |
| `lib/briefing.js` | Plan → write → voice → join pipeline, plus the morning top-up |
| `lib/ai.js` | Vercel AI Gateway: `google/gemini-2.5-flash` for writing; Fish Audio S3 Pro voices (free endpoint for automatic audio); per-model pacing and retries |
| `lib/drive.js` | Houston weather (Open-Meteo), NWS alerts and road headlines for the drive segment |
| `lib/inbox.js` | Stores newsletters from Gmail and turns them into feed items |
| `lib/notify.js` | Web push to subscribed phones |
| `lib/auth.js` | Passcode check |
| `tools/gmail-newsletters.gs` | The Google Apps Script that sends newsletters from Gmail |
| `lib/id3.js` | Writes the ID3 tag with per-story chapters and pictures |
| `lib/handlers/podcast.js` | The private podcast feed |
| `icons/art/`, `icons/podcast-cover.jpg` | Section and segment artwork for CarPlay and chapters, and the podcast cover |
| `lib/scores.js` | ESPN scoreboards, Houston results |
| `lib/games.js` | Trivia, the weekday case and the weekend mystery |
| `lib/mp3.js` | Joins MP3 clips into one constant-bitrate file and works out chapter times |
| `lib/store.js` | Vercel Blob storage for briefings, live snapshots and audio; deletes old audio |
| `assets/sound/` | Original theme music, pre-rendered at every sample rate and bitrate the voices can return |

### API

| Route | Access | What it does |
|---|---|---|
| `GET /api/briefing[?date=YYYY-MM-DD]` | open | Today's show (or the latest one) |
| `POST /api/build` | passcode, one rebuild every 45 minutes | "Build now" in Settings |
| `GET /api/build?mode=full\|topup\|public\|extras\|mystery\|spark\|word\|retone\|buzz\|scoreboard` | `CRON_SECRET` | Nightly build and morning top-up (Vercel Cron); the other modes redo one part of today's show (`extras` = cold open, joke, handoffs, sign-off and two truths and a lie; keeps today's mystery); add `&manual=1` to ignore weekend rules |
| `GET /api/ticker` | open | Scores and headlines for the ticker |
| `GET /api/commute` | passcode | Live drive time and incidents to work |
| `GET /api/evening` | `CRON_SECRET` | Drive-home show build, drive refresh and traffic alert (cron); `&force=build|refresh` |
| `GET /api/morning` | `CRON_SECRET` | Weather-warning and traffic alerts (cron) |
| `GET /api/watchdog` | `CRON_SECRET` | 3:40 AM check; rebuilds and alerts if the show is missing |
| `GET /api/live[?refresh=1]` | open (`refresh` needs the passcode) | Live feed |
| `POST /api/speak` | open (40 new clips a day without the passcode) | Audio for a live-feed item (cached) |
| `GET/POST /api/prefs` | read open, change with passcode | Stories per show, weekend show, her mix |
| `GET /api/podcast?k=TOKEN` | secret link | Private podcast RSS (token derived from the passcode and cron secret) |
| `GET /api/show` | open | Public podcast RSS (Plugged In Houston) |
| `GET /api/podcast?info=1` | passcode | The feed link for Settings |
| `GET/POST /api/push` | key open, subscribe with passcode | Morning alerts |
| `GET/POST /api/newsletters[?split=1\|2]` | `INBOX_KEY` | Newsletters from the Gmail script; `split` shows them as separate stories |
| `GET /api/sources` | open | How many items each feed returned |
| `GET /api/health[?tts=1&key=…]` | open (`tts` needs the key) | Config check; `tts=1` tests every voice |
| `GET /api/images?key=…` | `CRON_SECRET` | Fills in missing photos without rebuilding |
| `GET /api/audition?key=…[&model=…&voices=…&text=…]` | `CRON_SECRET` | Sample clips for comparing voices |

## Environment

| Variable | Used for |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (set automatically when the store is connected) |
| `CRON_SECRET` | Authenticates cron builds and the admin routes |
| `TOMTOM_KEY` | TomTom routing, geocoding and traffic incidents (free tier) |
| `COMMUTE_FROM`, `COMMUTE_TO` | Private start and destination of the weekday drive |
| `APP_PASSCODE` | The passcode the app asks for once per phone (unset = no lock) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web push for morning alerts |
| `INBOX_KEY` | Shared with the Gmail Apps Script |
| `AI_GATEWAY_API_KEY` | Optional. On Vercel the function's OIDC token is used instead |
| `PLUGGED_TEXT_MODEL` | Optional writing-model override |
| `PLUGGED_MYSTERY_MODEL` | Optional model for mysteries, the morning spark and the standards pass (default `google/gemini-2.5-pro`) |
| `GOODREADS_USER_ID` | Optional. Her Goodreads user number, for book picks from her shelves |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | Optional. Reddit API "script" app for the front page and r/houston |
| `PLUGGED_TTS_GAP_MS` | Optional. Spacing between voice requests per model (default 12500 ms, which fits 5 a minute) |

## Gmail newsletters setup (one time)

1. Open [script.google.com](https://script.google.com), make a new project, and paste `tools/gmail-newsletters.gs`.
2. Project Settings → Script properties → add `INBOX_KEY` with the value from Vercel.
3. Choose `setup` in the function menu and click Run, then approve Gmail access. It runs every night at 1 AM after that; `sendNow` sends immediately.

To add a newsletter, add its sender to `SENDERS` in the script, and to `lib/inbox.js` so it gets the right section.

## Setup still waiting on Nikki (needs her computer)

Done: Gmail newsletters script, TomTom key, Spotify submission (Plugged In Houston). Vercel project shows as linked to GitHub, but pushes to main were not auto-deploying as of Dec 5, 2026; check Settings → Git on the plugged-in project.
1. **Reddit**: turn on Daily Digest (and Breaking news email) under Reddit → Settings → Manage emails → Newsletters, and update the Apps Script "Plugged In newsletters" with the latest `tools/gmail-newsletters.gs` (it adds `noreply@redditmail.com`).

On the phone: open https://plugged-in-six.vercel.app in Safari, Add to Home Screen, enter the passcode once there (the toolbox's in-app tab can't remember it), turn on Morning alerts, and Add to Apple Podcasts.

## Cost

The daily briefing uses the AI Gateway for writing and editorial review. Live and Trending refreshes use source text and feed metadata. Automatic speech uses only the free Fish Audio endpoint. Show audio older than 7 days, live-feed clips older than 3 days, stored newsletters older than 7 days and voice auditions are deleted after each build. Rebuilds from the app are limited to one every 45 minutes.

## Deploying

The Vercel project isn't connected to the GitHub repo yet, so each push needs a manual production deployment (or connect it once under Vercel → Project → Settings → Git). Pushes do reach Cloudflare automatically; see below.

## Keeping the two copies in sync

This repo is the canonical source, the same setup as WTM. Each push to `main` runs `dispatch-cloudflare-sync.yml`, which mirrors the shared app files into `plugged-in-cloudflare` and deploys it with Wrangler. Cloudflare-only paths (`functions/`, `scripts/`, `wrangler.jsonc`, `.github/`, `SYNC_POLICY.md`) are never overwritten. The Cloudflare copy serves the same app and proxies `/api/*` to the Vercel deployment, so there is one backend and one set of secrets.

Secrets: `SYNC_REPO_TOKEN` in both repos; `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the Cloudflare repo.

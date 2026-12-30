import {mediaPlayer,prepareEpisode,deviceURL,localSource,localVoices} from './device-player.js';
import { jokeForDay, levelClip, dailyJoke, jokeLine, unheard, cutExtras, arrivalRecord, compareTrafficWithTrips, distinctContext, editionStories, sportsSpoiler, typicalCommute } from './experience.js';

// Plugged In 2.0 — Nikki's morning news show + live feed.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cssUrl = (u) => (u ? `url('${String(u).replace(/'/g, '%27').replace(/\s/g, '%20').replace(/\\/g, '%5C').replace(/\(/g, '%28').replace(/\)/g, '%29')}')` : 'none');
const store = {
  get(k, d) { try { const v = localStorage.getItem(`pi.${k}`); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`pi.${k}`, JSON.stringify(v)); } catch {} },
};
const CAT_COLOR = { top: 'var(--c-top)', politics: 'var(--c-politics)', houston: 'var(--c-houston)', tech: 'var(--c-tech)', money: 'var(--c-money)', culture: 'var(--c-culture)', sports: 'var(--c-sports)' };
const CAT_LABEL = { top: 'Top Stories', politics: 'Politics', houston: 'Houston', tech: 'Tech & AI', money: 'Money', culture: 'Pop Culture', sports: 'Sports' };
const CATS = [['all', 'All'], ['top', 'Top'], ['politics', 'Politics'], ['houston', 'Houston'], ['tech', 'Tech & AI'], ['money', 'Money'], ['culture', 'Culture'], ['sports', 'Sports']];
const SPEEDS = [1, 1.15, 1.3, 1.5];
const COUNTS = [10,14,18,22].map(n=>[n,n+' stories']);
const spoilersHidden = () => store.get('hideScores', false);
const visibleStories = (stories = []) => spoilersHidden() ? stories.filter((s) => !sportsSpoiler(s)) : stories;
const HOST = { maya: 'Maya', theo: 'Theo' };
const storyCardContext = (story) => distinctContext(story.update?.change || story.gist, story.headline);

let briefing = null;
let localWorker;
let queue = [];
let qIndex = 0;
let queueKind = null;
let queueEdition = '';
let queueVariant = 'full';
let live = null;
let liveFilter = 'all';

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
/* ---------------- server calls + passcode ---------------- */
// Changes (settings, rebuilds, audio) need the passcode, entered once per phone.
async function api(path, { method = 'GET', json: body, quiet = false, passcode } = {}) {
  const headers = {};
  const key = passcode ?? store.get('key', '');
  if (key) headers['x-pi-key'] = key;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const r = await appRequest(path, { method, headers, cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await r.json().catch(() => ({ ok: false, error: 'Unexpected response' }));
  if (r.status === 401 && d.locked && !quiet) askPasscode();
  return d;
}
let afterUnlock;
function askPasscode(action) {
  if (typeof action === 'function') afterUnlock = action;
  const dlg = $('#lockDlg');
  if (dlg.open) return;
  $('#lockInput').value = ''; $('#lockMsg').textContent = '';
  dlg.showModal(); setTimeout(() => $('#lockInput').focus(), 50);
}
$('#lockForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const value = $('#lockInput').value.trim();
  if (!value) return;
  const button = e.currentTarget.querySelector('[type=submit]');
  if (button) button.disabled = true;
  const d = await api('/api/prefs', { method: 'POST', json: {}, quiet: true, passcode: value }).catch(() => null);
  if (button) button.disabled = false;
  if (!$('#lockDlg').open) return;
  if (!d?.ok) {
    $('#lockMsg').textContent = d ? 'That passcode didn’t work. Check it and try again.' : 'The connection dropped. Try again.';
    return;
  }
  store.set('key', value);
  const action = afterUnlock;
  afterUnlock = null;
  $('#lockDlg').close();
  toast('Unlocked on this phone');
  renderSettings();
  syncInterests(true);
  // The drive segment is only sent to an unlocked phone.
  loadPrefs();
  loadBriefing();
  if (action) action();
  else loadTraffic();
});
$('#lockCancel').addEventListener('click', () => $('#lockDlg').close());
$('#lockDlg').addEventListener('close', () => { afterUnlock = null; });

/* ---------------- what she likes ---------------- */
// Opening, saving and finishing stories nudge a section up; skipping nudges it down.
// Scores fade by 5% a day, and the overnight build leans the lineup toward them.
const dayNum = () => Math.floor(Date.now() / 86400e3);
function interests() {
  const st = store.get('interests', { scores: {}, day: dayNum() });
  const gap = dayNum() - (st.day || dayNum());
  if (gap > 0) { for (const k in st.scores) st.scores[k] = Math.round(st.scores[k] * 0.95 ** gap * 10) / 10; st.day = dayNum(); store.set('interests', st); }
  return st;
}
function bump(cat, v) {
  if (!CAT_LABEL[cat]) return;
  const st = interests();
  st.scores[cat] = Math.max(-20, Math.min(20, (st.scores[cat] || 0) + v));
  store.set('interests', st);
  clearTimeout(bump._t); bump._t = setTimeout(() => syncInterests(), 15000);
}
async function syncInterests(force = false) {
  const st = interests();
  if (!force && st.syncedDay === dayNum() && st.syncedAt && Date.now() - st.syncedAt < 3600e3) return;
  const d = await api('/api/prefs', { method: 'POST', json: { interests: st.scores }, quiet: true }).catch(() => null);
  if (d?.ok) { st.syncedAt = Date.now(); st.syncedDay = dayNum(); store.set('interests', st); }
}

const mins = (s) => Math.max(1, Math.round((s || 0) / 60));
const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
function ago(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!isFinite(m)) return '';
  if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
}
function highlightWord(text, term) {
  const safe = esc(text);
  if (!term) return safe;
  const re = new RegExp(`\\b(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*)`, 'i');
  return safe.replace(re, '<mark class="lw">$1</mark>');
}
const bookmarkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>';
const playSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none"><path d="M8 5.5v13l10.5-6.5z"/></svg>';

/* ---------------- navigation ---------------- */
function showView(name) {
  if (name === 'listen') name = 'today'; // Library now lives at the bottom of Today
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${name}`));
  $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.view === ({saved:'today',trending:'live'}[name]||name)));
  if (name !== 'settings') store.set('view', name);
  window.scrollTo(0, 0);
  if (name === 'today') radioLibrary();
  if (name === 'settings') usagePanel();
  if (name === 'live') loadLive();
  if (name === 'trending') { renderReddit(); loadLive(); }
  if (name === 'today') fitSpark();
  if (name === 'words') renderWords();
  if (name === 'saved') renderSaved();
}
$$('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));
$$('[data-open]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.open)));

/* ---------------- saved ---------------- */
const savedList = () => store.get('saved', []);
const isSaved = (id) => savedList().some((s) => s.id === id);
function toggleSave(story) {
  let list = savedList();
  if (list.some((s) => s.id === story.id)) { list = list.filter((s) => s.id !== story.id); toast('Removed from Saved'); }
  else { list.unshift({ ...story, episodeDate: bkey(), savedAt: Date.now() }); toast('Saved for later'); bump(story.cat, 2); }
  store.set('saved', list.slice(0, 200));
  $$(`[data-save="${story.id}"]`).forEach((b) => b.classList.toggle('on', isSaved(story.id)));
  if ($('#view-saved').classList.contains('is-active')) renderSaved();
  return isSaved(story.id);
}

/* ---------------- today ---------------- */
// The backend schedules shows in Houston time. Keep looking for the PM
// edition after noon even if the morning episode was already rendered.
const showSlot = () => `${currentHoustonDate()}-${houstonNow().hour >= 12 ? 'pm' : 'am'}`;
let shownFor = '';
let edition = 'auto';
let pmReady = false;
let briefingRequest = 0;
let briefingCheck = 0;
let buildingRetry;
async function loadBriefing() {
  clearTimeout(buildingRetry);
  const request = ++briefingRequest;
  const requested = edition;
  briefingCheck = Date.now();
  if (!briefing) $('#featured').innerHTML = '<div class="feat skeleton"></div>';
  let data = null;
  try {
    const key = store.get('key', '');
    const r = await appRequest(`/api/briefing?edition=${requested}`, { cache: 'no-store', headers: key ? { 'x-pi-key': key } : {} });
    if (!r.ok) throw new Error('Briefing unavailable');
    data = await r.json();
    if (data.briefing) {
      const key = data.briefing.edition === 'pm' ? 'pm' : 'am';
      store.set(`lastBriefing.${key}`, data.briefing);
    }
  } catch {
    const cachedEdition = requested === 'auto' ? showSlot().split('-').at(-1) : requested;
    const legacy = store.get('lastBriefing', null);
    const cached = store.get(`lastBriefing.${cachedEdition}`, null) ||
      ((legacy?.edition || 'am') === cachedEdition ? legacy : null);
    if (cached) data = { briefing: cached, stale: true, offline: true };
  }
  if (request !== briefingRequest) return;
  briefing = prepareEpisode(data?.briefing || null);
  if(data?.health)store.set('latestChecks',data.health);
  if (data?.editions) pmReady = Boolean(data.editions.pm);
  if (pmReady && store.get('lastBriefing.pm', null)?.date !== currentHoustonDate() && queueEdition && !queueEdition.endsWith('-pm')) {
    api('/api/briefing?edition=pm', { quiet: true }).then((result) => {
      if (result?.briefing?.edition === 'pm') store.set('lastBriefing.pm', result.briefing);
      renderCarSwitch();
    }).catch(() => {});
  }
  renderCarSwitch();
  shownFor = showSlot();
  const switcher = $('#editionSeg');
  switcher.hidden = false;
  switcher.innerHTML = [['auto', 'Auto'], ['am', 'Morning show'], ['pm', 'Drive home']].map(([v, label]) =>
    `<button type="button" class="${requested === v ? 'is-on' : ''}" data-ed="${v}" aria-pressed="${requested === v}">${label}</button>`).join('');
  $$('#editionSeg button').forEach((button) => button.addEventListener('click', () => {
    if (edition === button.dataset.ed) return;
    edition = button.dataset.ed;
    loadBriefing();
  }));
  renderToday({ ...data, waitingForEvening: requested === 'pm' });
  renderHealth(data, requested);
  if (data?.building) buildingRetry = setTimeout(loadBriefing, 30_000);
  else if (data?.health && Object.values(data.health).some((h) => h?.retrying)) buildingRetry = setTimeout(loadBriefing, 120_000);
  return briefing;
}
// A plain note when the watchdog found something missing from today's show.
function renderHealth(data, requested) {
  const el = $('#healthBanner'); if (!el) return;
  const ed = briefing?.edition === 'pm' || (requested === 'pm' && !briefing) ? 'pm' : 'am';
  const h = data?.health?.[ed];
  const today = !briefing || briefing.date === currentHoustonDate();
  el.hidden = !h || h.ok || !h.text || !today || data?.offline;
  if (!el.hidden) { el.textContent = h.text; el.classList.toggle('is-fixing', Boolean(h.retrying)); }
}
const recheckShow = () => {
  if (document.hidden || !shownFor || Date.now() - briefingCheck < 20_000) return;
  const slot = showSlot();
  const pendingMorning=slot.endsWith('-am') && edition!=='pm' && briefing?.date!==currentHoustonDate() && Date.now()-briefingCheck>=300000;
  if (pendingMorning || slot !== shownFor || (slot.endsWith('-pm') && (edition === 'auto' || (queueEdition && !queueEdition.endsWith('-pm'))) && !pmReady) ||
      (edition === 'pm' && !briefing)) loadBriefing();
};
document.addEventListener('visibilitychange', recheckShow);
setInterval(recheckShow, 60_000);

const bkey = () => (briefing ? `${briefing.date}${briefing.edition === 'pm' ? '-pm' : ''}` : '');
function heardSet() { return new Set(store.get(`heard.${bkey()}`, [])); }
function markHeard(id, key = bkey()) {
  if (!key) return;
  const h = new Set(store.get(`heard.${key}`, []));
  h.add(id);
  const story=findStory(id) || queue.find(q=>q.storyId===id)?.snapshot;
  const history=store.get('heardLog',[]).filter(x=>x.id!==id);
  store.set('heardLog',[{id,at:Date.now(),title:story?.headline?.trim().toLowerCase(),change:story?.update?.change||''},...history].slice(0,400));
  digest();
  freeReport(briefing);driveStatus();showFeatures();
  store.set(`heard.${key}`, [...h]);
  updateDriveProgress();
  renderBubbles();
}
const readSet = () => new Set(store.get(`read.${bkey()}`, []));
function markRead(id) { if (!briefing) return; const r = readSet(); r.add(id); store.set(`read.${bkey()}`, [...r]); renderBubbles(); }

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
function tickClock() {
  const d = new Date();
  const dl = $('#dateline'); if (dl) dl.textContent = `${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  const t = $('#todayTitle'); if (t) t.textContent = greeting(d);
}
setInterval(tickClock, 30e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tickClock(); });

function renderToday(data) {
  setTimeout(() => { if (document.querySelector('#view-words.is-active')) renderGames(); }, 0);
  const now = new Date();
  tickClock();
  const b = briefing;
  $('#headlineBackup').hidden=!b || b.stories.length>0;
  $('#view-today').dataset.pm=String(b?.edition==='pm');
  digest();
  freeReport(briefing);driveStatus();showFeatures();
  radioLibrary();
  if (!b) {
    const evening = data.waitingForEvening;
    $('#briefingEmpty h2').textContent = evening ? 'The drive-home show isn’t ready yet' : 'Today’s show isn’t ready yet';
    $('#briefingEmpty p').textContent = evening ? 'It will appear here when it’s ready. You can still check live traffic with Leaving now.'
      : data.building ? 'Building today’s show now. This page will update when it’s ready.'
        : 'The morning show builds overnight. You can also build it now.';
    $('#buildNowEmpty').hidden = evening || data.building;
    ['#featured', '#featuredDots', '#bubbles', '#stories', '#lightningWrap'].forEach((s) => { $(s).innerHTML = ''; });
    $('#briefingEmpty').hidden = false; $('#drive').hidden = true; $('#moreHead').hidden = true;
    $('#sourceHeadlines').hidden = true;
    return;
  }
  $('#briefingEmpty').hidden = true; $('#drive').hidden = false;
  const stories = visibleStories(b.stories);
  renderBubbles();

  // Featured carousel: the three most important stories (ties keep show order).
  const feats = stories.map((s, i) => ({ s, i, w: Number(s.importance) || 5 })).sort((a, b) => b.w - a.w || a.i - b.i).slice(0, 3).map((x) => x.s);
  const heard = heardSet();
  $('#featured').innerHTML = feats.map((s, i) => {
    const readMin = Math.max(1, Math.round(String(s.full || '').split(/\s+/).length / 220));
    const host = s.host ? HOST[s.host] : null;
    const srcs = [...new Set((s.sources || []).map((x) => x.name))];
    return `
    <article class="feat ${s.image ? '' : 'feat-art'}" data-story="${s.id}" style="--cat:${CAT_COLOR[s.cat] || 'var(--accent)'}" tabindex="0" aria-label="${esc(s.headline)}">
      <div class="feat-img" style="background-image:${cssUrl(s.image || `/icons/art/${s.cat || 'top'}.jpg`)}"></div>
      <div class="feat-top">
        <span class="pill">${esc(s.catLabel || CAT_LABEL[s.cat] || '')}</span>
        <span class="feat-count">${i + 1}<small>/${feats.length}</small></span>
      </div>
      <div class="feat-body">
        ${i === 0 ? '<span class="feat-kicker">Top story</span>' : ''}
        <h2>${esc(s.headline)}</h2>
        ${storyCardContext(s) ? `<p>${esc(storyCardContext(s))}</p>` : ''}
        <div class="feat-foot">
          ${host ? `<span class="host-chip host-${s.host}" title="Read by ${host}"><i>${host[0]}</i>${host}</span>` : ''}
          <span class="feat-stat">${readMin} min read</span>
          <span class="feat-stat">${mins(s.audio?.seconds) || 1} min listen</span>
        </div>
        <div class="feat-actions">
          ${b.full?.url || s.audio?.url ? `<button class="feat-listen" type="button" data-listen="${s.id}">${playSvg}<span>Listen</span><i class="eq" aria-hidden="true"><b></b><b></b><b></b></i></button>` : ''}
          <button class="feat-save" type="button" data-save="${s.id}" aria-label="Save for later"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg></button>
        </div>
        ${heard.has(s.id) ? '<span class="feat-heard">Heard</span>' : ''}
      </div>
    </article>`;
  }).join('');
  $('#featuredDots').innerHTML = feats.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('');
  const fe = $('#featured');
  fe.onscroll = () => {
    const i = Math.round(fe.scrollLeft / (fe.firstElementChild?.offsetWidth + 12 || 1));
    $$('#featuredDots i').forEach((d, j) => d.classList.toggle('on', i === j));
  };

  // Drive card.
  const total = b.full?.seconds || b.totalSeconds;
  const resume = playbackProgress();
  $('#playDrive').disabled = !!b.textOnly;
  renderListeningLength();
  $('#playDriveLabel').textContent = resume && resume.date === b.date && resume.index > 0 ? 'Pick up where you left off' : 'Your drive';
  $('#playDriveMeta').textContent = `${mins(total)} min with Maya and Theo, ${stories.length} stories${data.stale ? `, from ${new Date(b.builtAt).toLocaleDateString('en-US', { weekday: 'long' })}` : ''}${data.offline ? ', offline copy' : ''}`;
  updateDriveProgress();
  renderDriveCard();

  renderReddit();
  $('#sparkWrap').innerHTML = happyHourHTML(b.edition === 'pm' ? b.games?.happyHour : null) + sparkHTML(b.games?.spark);
  bindBookActions(b.games?.spark?.book);
  // Even cards: each is the same height; long ones fade out and open on tap.
  fitSpark();

  // More for you.
  const skipped = skippedSet(), shown = new Set(feats.map((s) => s.id));
  const rest = byTaste(stories.filter((s) => !shown.has(s.id) && !skipped.has(s.id)));
  $('#moreHead').hidden = !rest.length;
  $('#stories').innerHTML = rest.map((s) => rowHTML(s)).join('');
  const linked = visibleStories(b.sourceHeadlines || []);
  $('#sourceHeadlines').hidden = !linked.length;
  $('#sourceHeadlines ul').innerHTML = linked.map((item) =>
    `<li><a href="${esc(item.link)}" target="_blank" rel="noopener">${esc(item.title)}</a><small>${esc(item.outlet)}</small></li>`).join('');
  $('#lightningWrap').innerHTML = lightningHTML(spoilersHidden() ? null : b.lightning);
  $('[data-lightning-play]')?.addEventListener('click', () => { const idx = buildQueue().findIndex((q) => q.id === 'lightning'); if (idx >= 0) startBriefing(idx, 0); });

  bindStoryHandles(document.getElementById('view-today'));
  collectWords(stories, b.date);
  maybeAutoOffline();
}

function renderBubbles() {
  if (!briefing) return;
  const read = readSet(); const heard = heardSet();
  const cats = [];
  const stories = visibleStories(briefing.stories);
  for (const s of stories) if (!cats.includes(s.cat)) cats.push(s.cat);
  $('#bubbles').innerHTML = cats.map((c) => {
    const list = stories.filter((s) => s.cat === c);
    const img = list.find((s) => s.image)?.image;
    const unread = list.some((s) => !read.has(s.id) && !heard.has(s.id));
    return `<button class="bubble ${unread ? 'unread' : ''}" type="button" role="listitem" data-bubble="${c}" style="--cat:${CAT_COLOR[c] || 'var(--accent)'}">
      <span class="bubble-ring"><span class="bubble-img" style="display:block;background-image:${cssUrl(img)}"></span></span><span>${esc(CAT_LABEL[c] || c)}</span></button>`;
  }).join('');
  $$('[data-bubble]').forEach((el) => el.addEventListener('click', () => openSkim(stories.filter((s) => s.cat === el.dataset.bubble))));
}

// The newsletters (from her Gmail) a story drew on.
const inboxNames = (s) => [...new Set((s.sources || []).filter((x) => x.newsletter).map((x) => x.name))];
const srcName = (s) => inboxNames(s)[0] || s.sources?.[0]?.name || '';
const inboxChip = (s) => (inboxNames(s).length ? '<span class="inbox-chip">From your inbox</span>' : '');

// "More like this" and "Skip" on each story. They work on the phone alone, so they still
// shape the page on days with no AI writing. Votes share the key the reader uses.
const liked = (id) => store.get(`feedback.${bkey()}.${id}`, {}).vote === 1;
const skippedSet = () => new Set(store.get(`skipped.${bkey()}`, []));
function byTaste(stories) {
  const scores = interests().scores;
  return stories.map((s, i) => ({ s, at: i - Math.max(-6, Math.min(6, scores[s.cat] || 0)) * 0.5 })).sort((a, b) => a.at - b.at).map((x) => x.s);
}
function likeStory(id, btn) {
  const s = findStory(id); if (!s) return;
  const key = `feedback.${bkey()}.${id}`, state = store.get(key, {}), on = state.vote !== 1;
  store.set(key, { ...state, vote: on ? 1 : 0, more: on });
  bump(s.cat, ((on ? 1 : 0) - (state.vote || 0)) * 3); syncInterests(true);
  btn.setAttribute('aria-pressed', String(on));
  toast(on ? `More ${CAT_LABEL[s.cat] || 'stories like this'} from now on` : 'Cleared');
  api('/api/story-feedback', { method: 'POST', quiet: true, json: { id, vote: on ? 1 : 0, headline: s.headline, cat: s.cat, gist: s.gist } }).catch(() => null);
}
function skipStory(id) {
  const s = findStory(id); if (!s) return;
  store.set(`skipped.${bkey()}`, [...skippedSet(), id]);
  bump(s.cat, -1);
  document.querySelectorAll(`#stories [data-story="${CSS.escape(id)}"]`).forEach((el) => el.remove());
  toast('Skipped');
}

function rowHTML(s, { removable = false } = {}) {
  return `<article class="row ${s.image ? '' : 'noimg'}" data-story="${s.id}" style="--cat:${CAT_COLOR[s.cat] || 'var(--accent)'}" tabindex="0">
    <div class="row-top">
      <div class="row-text">
        <div class="row-tags"><span class="row-cat">${esc(s.catLabel || CAT_LABEL[s.cat] || '')}</span>${inboxChip(s)}${s.late ? '<span class="new">Just in</span>' : ''}${s.update ? '<span class="new">Update</span>' : ''}</div>
        <h3>${esc(s.headline)}</h3>
        ${storyCardContext(s) ? `<p>${esc(storyCardContext(s))}</p>` : ''}
      </div>
      ${s.image ? `<div class="row-thumb" style="background-image:${cssUrl(s.image)}"></div>` : ''}
    </div>
    <div class="row-meta">
      <span class="row-src">${esc(srcName(s))}</span><span class="row-dur">${mins(s.audio?.seconds)} min${s.host ? ` with ${HOST[s.host] || ''}` : ''}</span>
      <span class="row-actions">
        ${s.audio?.url || briefing?.full?.url ? `<button class="mini" type="button" data-listen="${s.id}" aria-label="Listen">${playSvg}</button>` : ''}
        <button class="mini ${isSaved(s.id) ? 'on' : ''}" type="button" data-save="${s.id}" aria-label="${removable ? 'Remove from Saved' : 'Save for later'}">${bookmarkSvg}</button>
      </span>
    </div>
    ${removable ? '' : `<div class="row-taste"><button type="button" data-more="${s.id}" aria-pressed="${liked(s.id)}">More like this</button><button type="button" data-skip="${s.id}">Skip</button></div>`}
  </article>`;
}

const kfmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n || 0));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
let trGeo = store.get('trGeo', 'us');
function renderSearches() {
  const el = $('#searchWrap'); if (!el) return;
  const t = (live || store.get('liveCache', null))?.trends || {};
  const list = ((trGeo === 'tx' ? t.tx : t.us) || []).filter((x) => !spoilersHidden() || !sportsSpoiler({ title: [x.title, x.why, ...x.news.map((n) => n.title)].join(' ') }));
  const geoBtns = `<div class="tr-geo">${[['us', 'Across the US'], ['tx', 'In Texas']].map(([v, l]) => `<button type="button" class="chip ${trGeo === v ? 'on' : ''}" data-geo="${v}">${l}</button>`).join('')}</div>`;
  el.innerHTML = geoBtns + (list.length ? `<div class="ts-list">${list.map((x) => {
    const top = x.news[0];
    return `<article class="ts">
      <a class="ts-main" href="${esc(top.url)}" target="_blank" rel="noopener">
        ${x.image ? `<img class="ts-img" src="${esc(x.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
        <div class="ts-body"><h3>${esc(x.title)}</h3>${x.traffic ? `<span class="ts-traffic">${esc(x.traffic)} searches</span>` : ''}<p>${esc(x.why)}</p></div>
      </a>
      <ul class="ts-news">${x.news.map((n) => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener"><span>${esc(n.title)}</span><b>${esc(n.source || host(n.url))}</b></a></li>`).join('')}</ul>
    </article>`; }).join('')}</div><p class="hint">What people are searching on Google right now. Updates every few minutes.</p>` : (live ? '<p class="hint">Nothing trending here yet. Check back in a few minutes.</p>' : '<div class="skeleton" style="height:110px;margin-top:8px"></div><div class="skeleton" style="height:110px;margin-top:12px"></div>'));
  $$('[data-geo]', el).forEach((b) => b.addEventListener('click', () => { trGeo = b.dataset.geo; store.set('trGeo', trGeo); renderSearches(); }));
}

function renderSocial() {
  const el = $('#socialWrap'); if (!el) return;
  const list = ((live || store.get('liveCache', null))?.social || []).filter((x) => !spoilersHidden() || !sportsSpoiler({ title: [x.topic, x.about, x.post?.text, x.topReply?.text].join(' ') }));
  el.innerHTML = list.length ? `<section class="trend" aria-label="On Bluesky">
    ${list.map((x) => `<article class="tr">
      <h3 class="tr-topic">${esc(x.topic)}</h3>${x.about ? `<p class="tr-about">${esc(x.about)}</p>` : ''}
      <a class="tr-post" href="${esc(x.post.url)}" target="_blank" rel="noopener">
        ${x.post.image ? `<img class="tr-img" src="${esc(x.post.image)}" alt="${esc(x.post.alt || '')}" loading="lazy" onerror="this.remove()">` : ''}
        <p>${esc(x.post.text)}</p>
        ${x.post.link?.title ? `<span class="tr-link">${esc(x.post.link.title)}<i>${esc(host(x.post.link.url))}</i></span>` : ''}
        <span class="tr-meta"><b>${esc(x.post.author)}</b><span>${kfmt(x.post.likes)} likes</span></span></a>
      ${x.topReply ? `<a class="tr-reply" href="${esc(x.topReply.url)}" target="_blank" rel="noopener"><span class="tr-label">Top reply</span><p>${esc(x.topReply.text)}</p><span class="tr-meta"><b>${esc(x.topReply.author)}</b><span>${kfmt(x.topReply.likes)} likes</span></span></a>` : ''}
    </article>`).join('')}<p class="hint">Trending topics on Bluesky, with the most-liked post and reply.</p></section>` : (live ? '<p class="hint">Nothing trending on Bluesky yet.</p>' : '<div class="skeleton" style="height:140px;margin-top:8px"></div>');
}

$$('#trendSeg button').forEach((b) => b.addEventListener('click', () => {
  $$('#trendSeg button').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
  $$('.tr-pane').forEach((p) => { p.hidden = p.id !== `pane-${b.dataset.tr}`; });
}));

function renderBuzz() {
  const el = $('#buzzWrap'); if (!el) return;
  const z = briefing?.buzz; const ch = (briefing?.full?.chapters || []).find((c) => c.id === 'buzz');
  if (spoilersHidden() || !z || (!ch && !z.parts?.[0]?.audio?.url)) { el.innerHTML = ''; return; }
  const secs = (z.parts || []).reduce((t, p) => t + (p.audio?.seconds || 0), 0);
  el.innerHTML = `<button class="buzz-card" type="button" data-listen="buzz"><span class="buzz-play">${playSvg}</span><span><b>Hear the rundown</b><span>${esc((z.topics || []).slice(0, 3).join(', '))}${secs ? `. About ${Math.max(1, Math.round(secs / 60))} min with Theo and Maya` : ''}</span></span></button>`;
  bindStoryHandles(el);
}

function renderReddit() {
  renderSocial(); renderBuzz();
  const el = $('#redditWrap'); if (!el) return;
  const list = visibleStories((live || store.get('liveCache', null))?.reddit);
  // The Reddit section only appears when there's Reddit data (needs Reddit API access).
  const rBtn = $('#trendSeg [data-tr="reddit"]');
  if (rBtn) { rBtn.hidden = !list.length; if (!list.length && rBtn.classList.contains('is-on')) $('#trendSeg [data-tr="search"]')?.click(); }
  el.innerHTML = list.length ? `<section class="trend" aria-label="Reddit front page">
    <ol class="reddit-list">${list.slice(0, 12).map((p) => `<li><a href="${esc(p.link)}" target="_blank" rel="noopener"><span class="rd-title">${esc(p.title)}</span><span class="rd-meta">${esc(p.outlet.replace('Reddit · ', ''))}${p.score != null ? `<span>${kfmt(p.score)} upvotes</span><span>${kfmt(p.comments)} comments</span>` : ''}</span>${p.topComment ? `<span class="rd-comment"><b>Top comment</b>${esc(p.topComment.body)}</span>` : ''}</a></li>`).join('')}</ol><p class="hint">Today's top posts on Reddit, with the top comment on each.</p></section>` : '<p class="hint">Reddit\'s front page shows up here after your Gmail script\'s next run.</p>';
  renderSearches();
  const at = (live || store.get('liveCache', null))?.builtAt;
  const td = $('#trendDate'); if (td) td.textContent = at ? `Updated ${new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : 'What people are talking about';
}

function happyHourHTML(h) {
  if (!h) return '';
  return `<section class="hh" aria-label="After-work idea"><span class="spk-k">After-work idea</span><h3>${esc(h.name)}</h3><p class="hh-where">${esc(h.area)}</p>
    <p>${esc(h.deal ? `${h.time ? `Happy hour ${h.time}. ` : ''}${h.deal}.` : `${h.note ? `${h.note[0].toUpperCase()}${h.note.slice(1)}. ` : ''}Check their happy hour times before you go.`)}</p>
    <a class="link-btn" href="https://www.google.com/maps/search/${encodeURIComponent(`${h.name} Houston`)}" target="_blank" rel="noopener">Open in Maps</a></section>`;
}

function fitSpark() {
  const run = () => $$('#sparkWrap .spk').forEach((c) => {
    if (c.dataset.fit || !c.clientHeight) return;
    c.dataset.fit = '1';
    const inner = c.querySelector('.spk-in');
    const cs = getComputedStyle(c);
    const room = c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (inner && inner.scrollHeight > room + 1) {
      c.classList.add('long');
      c.insertAdjacentHTML('beforeend', '<button type="button" class="spk-fade" aria-expanded="false">Read more</button>');
      const expand = c.querySelector('.spk-fade');
      c.addEventListener('click', (event) => {
        if (event.target !== expand && event.target.closest('a,button')) return;
        const open = c.classList.toggle('open');
        expand.textContent = open ? 'Show less' : 'Read more';
        expand.setAttribute('aria-expanded', String(open));
      });
    }
  });
  requestAnimationFrame(run); setTimeout(run, 400);
  if (document.fonts?.ready) document.fonts.ready.then(run);
}

const bookButtons = [['more', 'More like this'], ['less', 'Less like this'], ['read', 'Already read']];
let bookFeedback = {};
function bookActions(book) {
  const current = bookFeedback[book.id]?.action || store.get(`bookVote.${book.title}|${book.author}`, '');
  return `<div class="spk-actions" role="group" aria-label="Book pick preferences">${bookButtons.map(([value, label]) =>
    `<button type="button" data-book-action="${value}" aria-pressed="${current === value}">${label}</button>`).join('')}</div>`;
}
function bindBookActions(book) {
  if (!book) return;
  const buttons = $$('#sparkWrap [data-book-action]');
  const shelf=document.createElement('button');
  shelf.className='link-btn';shelf.textContent='Save to bookshelf';
  buttons[0]?.parentElement?.after(shelf);
  shelf.onclick=()=>{
    const books=store.get('bookshelf',[]);
    if(!books.some(b=>b.title===book.title && b.author===book.author)) store.set('bookshelf',[{title:book.title,author:book.author},...books].slice(0,150));
    toast('Saved in Listen');
  };
  if (book.id && !bookFeedback[book.id]) {
    api(`/api/book-feedback?id=${encodeURIComponent(book.id)}`, { quiet: true }).then((result) => {
      if (!result.ok || bookFeedback[book.id] || !result.entry) return;
      bookFeedback[book.id] = result.entry;
      buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.bookAction === result.entry.action)));
    }).catch(() => {});
  }
  for (const button of buttons) button.onclick = async () => {
    const action = button.dataset.bookAction;
    if (button.getAttribute('aria-pressed') === 'true') return;
    buttons.forEach((element) => { element.disabled = true; });
    try {
      const result = await api('/api/book-feedback', { method: 'POST', quiet: true,
        json: { title: book.title, author: book.author, genre: book.genre, action } });
      if (result.locked) { askPasscode(() => button.click()); return; }
      if (!result.ok) throw new Error('Feedback unavailable');
      if (book.id) bookFeedback[book.id] = result.entry;
      store.set(`bookVote.${book.title}|${book.author}`, action);
      buttons.forEach((element) => element.setAttribute('aria-pressed', String(element === button)));
      toast(action === 'read' ? 'Marked as read' : 'Saved for future book picks');
    } catch { toast('Couldn’t save your book preference. Try again.'); }
    finally { buttons.forEach((element) => { element.disabled = false; }); }
  };
}

const sparkSourceLink = (link) => link?.url ? `<a class="spk-link" href="${esc(link.url)}" target="_blank" rel="noopener">${esc(link.label)}</a>` : '';
function sparkHTML(sp) {
  if (!sp) return '';
  const hasAudio = (briefing?.freeMode && !briefing.textOnly) || (briefing?.full?.chapters || []).some((c) => c.id === 'spark');
  const cards = [];
  if (sp.quote) cards.push(`<article class="spk spk-quote"><span class="spk-k">Quote of the day</span><blockquote>${esc(sp.quote.text)}</blockquote><p class="spk-by">${esc(sp.quote.by)}${sp.quote.source ? `<span class="spk-src">, ${esc(sp.quote.source)}</span>` : ''}</p>${sp.quote.context ? `<p class="spk-note">${esc(sp.quote.context)}</p>` : ''}${sparkSourceLink(sp.quote.link)}</article>`);
  if (sp.fact) cards.push(`<article class="spk spk-fact"><span class="spk-k">Fun fact</span><h3>${esc(sp.fact.title)}</h3><p>${esc(sp.fact.text)}</p>${sparkSourceLink(sp.fact.link)}</article>`);
  if (sp.poem) cards.push(`<article class="spk spk-poem"><span class="spk-k">${briefing?.edition === 'pm' ? 'A poem for the drive home' : 'A moment before the day'}</span>${sp.poem.title ? `<h3>${esc(sp.poem.title)}</h3>` : ''}<div class="spk-lines">${sp.poem.lines.map((l) => `<span>${esc(l)}</span>`).join('')}</div><p class="spk-note">${sp.poem.author ? esc(sp.poem.author) : 'Written for today’s show'}</p></article>`);
  if (sp.book) cards.push(`<article class="spk spk-book"><span class="spk-k">${sp.book.owned ? 'From your Book Nook' : 'Book pick'}</span><div class="spk-bookhead"><div class="spk-cover" aria-hidden="true"><b>${esc(sp.book.title)}</b><i>${esc(sp.book.author)}</i></div><div><h3>${esc(sp.book.title)}</h3><p class="spk-by">${esc(sp.book.author)}${sp.book.year ? `, ${esc(sp.book.year)}` : ''}</p></div></div><p>${esc(sp.book.blurb || sp.book.review)}</p>${sp.book.takeaway ? `<p class="spk-note">${esc(sp.book.takeaway)}</p>` : ''}${bookActions(sp.book)}</article>`);
  cards.forEach((c, i) => { cards[i] = c.replace(/^(<article class="[^"]+">)([\s\S]*)(<\/article>)$/, '$1<div class="spk-in">$2</div>$3'); });
  return `<section class="spark" aria-labelledby="sparkTitle">
    <div class="section-row"><h2 class="h2" id="sparkTitle">${briefing?.edition==="pm"?"After work":"Start your day"}</h2>${hasAudio ? `<button class="mini" type="button" data-listen="spark" aria-label="Hear the morning spark">${playSvg}</button>` : ''}</div>
    <div class="spk-row">${cards.join('')}</div>
  </section>`;
}

function lightningHTML(l) {
  if (!l?.items?.length) return '';
  return `<section class="lightning" aria-label="Lightning round">
    <div class="lightning-head"><div><h2 class="h2">Lightning round</h2><p>Quick hits with Theo</p></div>
    ${l.audio?.url ? `<button class="mini" type="button" data-lightning-play aria-label="Listen to the lightning round">${playSvg}</button>` : ''}</div>
    <ol>${l.items.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.line)}</a><span>${esc(x.outlet)}</span></li>`).join('')}</ol>
  </section>`;
}

const findStory = (id) => briefing?.stories.find((s) => s.id === id) || savedList().find((s) => s.id === id);

function bindStoryHandles(root) {
  $$('[data-story]', root).forEach((el) => {
    const open = (e) => { if (e.target.closest('button')) return; openReader(findStory(el.dataset.story)); };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(e); });
  });
  $$('[data-listen]', root).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); listenTo(b.dataset.listen); }));
  $$('[data-more]', root).forEach((b) => b.addEventListener('click', () => likeStory(b.dataset.more, b)));
  $$('[data-skip]', root).forEach((b) => b.addEventListener('click', () => skipStory(b.dataset.skip)));
  $$('[data-save]', root).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const s = findStory(b.dataset.save); if (s) toggleSave(s); }));
}

function listenTo(id) {
  if (spoilersHidden()) {
    const safe = visibleStories([findStory(id)].filter(Boolean))[0];
    if (!safe?.audio?.url) { toast('This clip is unavailable with spoilers hidden.'); return; }
    queueKind = 'single'; fullMode = false;
    queue = [{ id, title: safe.headline, kicker: safe.catLabel, url: safe.audio.url }];
    playAt(0);
    return;
  }
  const q = buildQueue();
  const idx = q.findIndex((x) => x.storyId === id || x.id === id || x.group === id);
  if (idx >= 0) { startBriefing(idx, 0); return; }
  const s = findStory(id);
  if (s?.audio?.url) { queueKind = 'single'; fullMode = false; queue = [{ id, title: s.headline, kicker: 'Saved story', url: s.audio.url }]; playAt(0); }
  else toast('No audio for this story');
}

/* ---------------- reader ---------------- */
let readerStory = null;
const READ_SIZES = [[17, 'S'], [19, 'M'], [21, 'L'], [23, 'XL']];
const THEMES = [['auto', 'Auto'], ['light', 'Light'], ['sepia', 'Sepia'], ['dark', 'Dark']];
const FONTS = [['serif', 'Serif'], ['sans', 'Sans']];

function applyReaderPrefs() {
  const r = $('#reader');
  const size = store.get('readSize', 19), theme = store.get('readTheme', 'auto'), font = store.get('readFont', 'serif');
  r.style.setProperty('--r-size', `${size}px`);
  r.className = `reader t-${theme} f-${font}`;
  $('#sizeSeg').innerHTML = READ_SIZES.map(([v, l]) => `<button type="button" class="${size === v ? 'is-on' : ''}" data-v="${v}">${l}</button>`).join('');
  $('#themeSeg').innerHTML = THEMES.map(([v, l]) => `<button type="button" class="${theme === v ? 'is-on' : ''}" data-v="${v}">${l}</button>`).join('');
  $('#fontSeg').innerHTML = FONTS.map(([v, l]) => `<button type="button" class="${font === v ? 'is-on' : ''}" data-v="${v}">${l}</button>`).join('');
  $$('#sizeSeg button').forEach((b) => b.onclick = () => { store.set('readSize', +b.dataset.v); applyReaderPrefs(); });
  $$('#themeSeg button').forEach((b) => b.onclick = () => { store.set('readTheme', b.dataset.v); applyReaderPrefs(); });
  $$('#fontSeg button').forEach((b) => b.onclick = () => { store.set('readFont', b.dataset.v); applyReaderPrefs(); });
}

function openReader(s) {
  if (!s || (spoilersHidden() && sportsSpoiler(s))) return;
  readerStory = s;
  markRead(s.id);
  bump(s.cat, 1);
  const w = s.word;
  const src = [...new Map((s.sources || []).map((x) => [x.name + (x.newsletter ? '*' : ''), x])).values()].map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}${x.newsletter ? ' (your email)' : ''}</a>`).join(', ');
  const updateSource = s.sources?.[s.update?.sourceIndex];
  const earlier = s.update?.history || [s.update?.previous || { headline: s.update?.previousHeadline }];
  const lead = distinctContext(s.gist, s.headline, s.update?.change);
  $('#readerBody').innerHTML = `
    ${s.image ? `<div class="r-hero" style="--cat:${CAT_COLOR[s.cat]};background-image:${cssUrl(s.image)}" role="img" aria-label=""></div>` : ''}
    <div class="r-cat" style="--cat:${CAT_COLOR[s.cat] || 'var(--accent)'}"><span class="pill">${esc(s.catLabel || CAT_LABEL[s.cat] || '')}</span></div>
    <h1 class="r-title" id="readerTitle">${esc(s.headline)}</h1>
    ${inboxNames(s).length ? `<p class="r-inbox">From your newsletters: ${esc(inboxNames(s).join(', '))}</p>` : ''}
    <div class="r-meta"><span>${esc(srcName(s))}</span><span>${mins(((s.full || '').split(/\s+/).length / 230) * 60)} min read</span>${s.host ? `<span>Read on air by ${HOST[s.host]}</span>` : ''}</div>
    ${s.update?.change ? `<section class="story-note" aria-label="Story timeline"><ol class="story-timeline">
      <li><strong>Latest update</strong><p>${esc(s.update.change)}</p>${updateSource?.url ? `<a href="${esc(updateSource.url)}" target="_blank" rel="noopener">${esc(updateSource.name)}</a>` : ''}</li>
      ${earlier.map((previous) => `<li><strong>Earlier report${previous.publishedAt && trafficTime(previous.publishedAt) ? ` · ${esc(trafficTime(previous.publishedAt))} CT` : ''}</strong>
        <p>${esc(previous.headline)}</p>${distinctContext(previous.gist, previous.headline) ? `<p>${esc(previous.gist)}</p>` : ''}
        ${previous.source?.url ? `<a href="${esc(previous.source.url)}" target="_blank" rel="noopener">${esc(previous.source.name)}</a>` : ''}</li>`).join('')}
    </ol></section>` : ''}
    ${s.feature==="Publisher excerpts"||s.feature==="Headline"?`<p class="hint">${esc(s.feature)} · Open the sources below for full coverage.</p>`:""}
    ${lead ? `<p class="r-lead">${highlightWord(lead, w?.term)}</p>` : ''}
    <button class="btn btn-ghost r-lost" type="button" id="lostBtn" aria-expanded="false">Quick version</button>
    <div class="r-simple" id="rSimple" hidden>${esc(s.simpler || s.gist)}</div>
    ${s.summary?.length ? `<section class="r-sum" aria-labelledby="sumTitle"><h2 id="sumTitle">The rundown</h2><ul>${s.summary.map((x) => `<li>${highlightWord(x, w?.term)}</li>`).join('')}</ul></section>` : ''}
    <div class="r-text">${String(s.full || '').split(/\n+/).filter(Boolean).map((p) => `<p>${highlightWord(p, w?.term)}</p>`).join('')}</div>
    ${s.whyToday || s.whyItMatters ? `<div class="r-why"><b>${s.whyToday ? 'Why it matters today' : 'Why it matters'}</b>${esc(s.whyToday || s.whyItMatters)}</div>` : ''}
    ${w ? `<div class="r-word"><b>Level-up word</b><div class="t">${esc(w.term)}</div><p>${esc(w.definition)}</p></div>` : ''}
    <details class="studio"><summary>Tell me more</summary><div id="deepDive"></div><button class="btn" id="trackStory">Follow story</button></details>
    <p class="r-sources">Sources: ${src}</p>
    <div class="drive-actions story-feedback">
      <button class="btn btn-ghost" id="alreadyHeard" type="button">Already heard it</button>
      <button class="btn btn-ghost vote" id="moreLikeThis" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.6L12.6 10H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7"/></svg>More like this</button>
      <button class="btn btn-ghost vote" id="lessLikeThis" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 13V4H4v9zM7 13l4 7c1.5 0 2.5-1 2.2-2.6L12.6 14H19a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 17.8 4H7"/></svg>Less like this</button>
      <button class="btn btn-ghost" id="checkStory" type="button">Compare sources</button>
    </div>
    <details class="studio"><summary>Why this story?</summary><p>${esc(s.feature||s.catLabel||CAT_LABEL[s.cat]||'News')} · ${s.sources?.length||0} sources${s.update?' · Follow-up':''}${s.importance?' · Editorial priority '+esc(s.importance)+'/10':''}</p><button class="link-btn" id="tuneTopic">Follow or mute a topic</button></details>
    <div id="storyReview"  aria-live="polite"></div>`;
  bindStoryFeedback(s);moreCoverage(s);
  $('#tuneTopic').onclick=()=>{closeReader();showView('settings');$('#mixPanel').open=true;$('#follow').focus();};
  $('#lostBtn').addEventListener('click', (e) => { const box = $('#rSimple'); box.hidden = !box.hidden; e.currentTarget.setAttribute('aria-expanded', String(!box.hidden)); });
  $('#readerSave').classList.toggle('on', isSaved(s.id));
  $('#aaPanel').hidden = true; $('#readerAa').setAttribute('aria-expanded', 'false');
  applyReaderPrefs();
  $('#reader').hidden = false; $('#reader').scrollTop = 0; document.body.classList.add('lock');
  history.pushState({ reader: s.id }, '', `#story-${s.id}`);
}
function bindStoryFeedback(story) {
  const date = story.episodeDate || bkey();
  const key = `feedback.${date}.${story.id}`;
  let state = store.get(key, {});
  const patch = (data) => { state = { ...state, ...data }; store.set(key, state); };
  const heard = $('#alreadyHeard'), more = $('#moreLikeThis'), less = $('#lessLikeThis'), check = $('#checkStory');
  heard.disabled = Boolean(state.heard);
  const showVote = () => {
    more.setAttribute('aria-pressed', String(state.vote === 1)); less.setAttribute('aria-pressed', String(state.vote === -1));
    more.classList.toggle('is-on', state.vote === 1); less.classList.toggle('is-on', state.vote === -1);
  };
  showVote();
  const vote = async (v) => {
    const next = state.vote === v ? 0 : v;
    const before = state.vote || 0;
    patch({ vote: next, more: next === 1 });
    showVote();
    if (next !== before) { bump(story.cat, (next - before) * 3); syncInterests(true); }
    const r = await api('/api/story-feedback', { method: 'POST', json: { id: story.id, vote: next, headline: story.headline, cat: story.cat, gist: story.gist } }).catch(() => null);
    if (r?.ok) toast(next === 1 ? 'Got it. More stories like this' : next === -1 ? 'Got it. Fewer stories like this' : 'Vote cleared');
    else if (!r?.locked) toast('Couldn’t save that right now');
  };
  heard.onclick = () => {
    patch({ heard: true });
    heard.disabled = true;
    if (date === bkey()) markHeard(story.id);
    toast('Marked as heard');
  };
  more.onclick = () => vote(1);
  less.onclick = () => vote(-1);
  const panel = $('#storyReview');
  const showCorrection = (review, applied) => {
    panel.innerHTML = `<section class="story-note"><strong>${applied ? 'Saved correction' : 'Suggested correction'}</strong>
      <p><b>Original</b> ${esc(review.before)}</p><p><b>Updated</b> ${esc(review.after)}</p>
      <blockquote>${esc(review.evidence)}</blockquote><p><a href="${esc(review.source.url)}" target="_blank" rel="noopener">${esc(review.source.name)}</a></p>
      ${applied ? '' : '<button class="btn" type="button" data-save-correction>Save correction</button>'}</section>`;
    panel.querySelector('[data-save-correction]')?.addEventListener('click', () => { patch({ correction: review }); showCorrection(review, true); });
  };
  if (state.correction) showCorrection(state.correction, true);
  check.onclick = () => {
    panel.innerHTML = '<form class="story-note"><label>Which claim should we check? <input name="claim" maxlength="280" placeholder="Optional, such as the date or total"></label> <button class="btn" type="submit">Check sources</button><p role="status"></p></form>';
    const form = panel.querySelector('form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const status = form.querySelector('p');
      const button = form.querySelector('button');
      button.disabled = true; status.textContent = 'Checking the original sources…';
      const result = await api('/api/factcheck', { method: 'POST', json: { date, id: story.id, claim: new FormData(form).get('claim') } }).catch(() => null);
      if (result?.status === 'correction') showCorrection(result, false);
      else status.textContent = result?.message || result?.error || 'The source check is unavailable right now.';
      button.disabled = false;
    });
  };
}

function closeReader(fromPop = false) {
  if ($('#reader').hidden) return;
  $('#reader').hidden = true; document.body.classList.remove('lock');
  if (!fromPop && location.hash.startsWith('#story-')) history.back();
}
$('#readerClose').addEventListener('click', () => closeReader());
window.addEventListener('popstate', () => closeReader(true));
$('#readerAa').addEventListener('click', (e) => { const p = $('#aaPanel'); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', String(!p.hidden)); });
$('#readerSave').addEventListener('click', (e) => { if (readerStory) e.currentTarget.classList.toggle('on', toggleSave(readerStory)); });
$('#readerListen').addEventListener('click', () => { if (readerStory) listenTo(readerStory.id); });

/* ---------------- skim (stories-style) ---------------- */
let skimList = []; let skimI = 0;
function openSkim(list, i = 0) {
  if (!list?.length) return;
  skimList = list; skimI = i; $('#skim').hidden = false; document.body.classList.add('lock'); renderSkim();
}
function closeSkim() { $('#skim').hidden = true; document.body.classList.remove('lock'); renderBubbles(); }
function renderSkim() {
  const s = skimList[skimI]; markRead(s.id);
  $('#skimBars').innerHTML = skimList.map((_, i) => `<i class="${i < skimI ? 'done' : i === skimI ? 'on' : ''}"></i>`).join('');
  $('#skimBg').style.setProperty('--cat', CAT_COLOR[s.cat] || '#222');
  $('#skimBg').style.backgroundImage = cssUrl(s.image);
  $('#skimCard').style.setProperty('--cat', CAT_COLOR[s.cat] || 'var(--accent)');
  $('#skimCard').innerHTML = `<span class="pill">${esc(s.catLabel || CAT_LABEL[s.cat] || '')}</span>
    <h2>${esc(s.headline)}</h2>${storyCardContext(s) ? `<p>${highlightWord(storyCardContext(s), s.word?.term)}</p>` : ''}
    <div class="skim-actions"><button class="primary" type="button" data-skim-more>Read the story</button>${s.audio?.url || briefing?.full?.url ? '<button type="button" data-skim-play>Listen</button>' : ''}</div>`;
  $('[data-skim-play]')?.addEventListener('click', () => listenTo(s.id));
  $('[data-skim-more]')?.addEventListener('click', () => { closeSkim(); openReader(s); });
}
$('#skimAll').addEventListener('click', () => openSkim(visibleStories(briefing?.stories)));
$('#skimClose').addEventListener('click', closeSkim);
$('#skimRight').addEventListener('click', () => { if (skimI < skimList.length - 1) { skimI++; renderSkim(); } else closeSkim(); });
$('#skimLeft').addEventListener('click', () => { if (skimI > 0) { skimI--; renderSkim(); } });
let touchX = null;
$('#skim').addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
$('#skim').addEventListener('touchend', (e) => {
  if (touchX == null) return; const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) > 50) (dx < 0 ? $('#skimRight') : $('#skimLeft')).click();
});
document.addEventListener('keydown', (e) => {
  if (!$('#skim').hidden) { if (e.key === 'Escape') closeSkim(); if (e.key === 'ArrowRight') $('#skimRight').click(); if (e.key === 'ArrowLeft') $('#skimLeft').click(); }
  else if (!$('#reader').hidden && e.key === 'Escape') closeReader();
});

/* ---------------- audio player ---------------- */
// The show plays as ONE continuous file with chapter markers, so iPhones keep
// going with the screen locked or in the car.
const audio = mediaPlayer($('#audio'),toast);
let speed = store.get('speed', 1);
let fullMode = false;
let lastChapter = -1;

function buildQueue() {
  if (!briefing) return [];
  const b = briefing;
  const label = (id) => {
    if (id === 'intro') return { title: b.edition === 'pm' ? 'Evening opening' : 'Morning opening', kicker: b.edition === 'pm' ? 'Maya opens the drive home' : 'Maya opens the morning show' };
    if (id === 'drive') return { title: b.edition === 'pm' ? 'Your drive home' : b.weekend ? 'Weekend weather' : 'Your drive', kicker: b.weekend ? 'Weather with Maya' : 'Weather and roads with Maya' };
    if (id === 'lightning') return { title: 'Lightning round', kicker: 'Quick hits with Theo' };
    if (id === 'trivia') return { title: 'Trivia', kicker: 'Trivia with Theo' };
    if (id === 'spark') return { title: 'Morning spark', kicker: b.games?.spark?.poem ? 'A moment before the day' : 'A quote and a fact' };
    if (id === 'buzz') return { title: "What the internet's talking about", kicker: 'Trending online with Theo and Maya' };
    if (id === 'scoreboard') return { title: 'Scoreboard', kicker: 'Houston, the Longhorns and around the leagues with Theo' };
    if (id === 'mystery') return { title: b.games?.mystery?.title || 'Mystery', kicker: b.games?.mystery?.type === 'case' ? `The case, day ${b.games.mystery.day} with Maya` : 'Two-minute mystery with Maya' };
    if (id === 'outro') return { title: 'Riddle answer and sign-off', kicker: 'Closing with Maya' };
    const idx = b.stories.findIndex((s) => s.id === id);
    const s = b.stories[idx];
    return { title: s?.headline || '', kicker: s?.section ? `${s.section} with Maya and Theo` : `${s?.feature || s?.catLabel || ''}${s?.host ? ` with ${HOST[s.host]}` : ''}`, storyId: id };
  };
  if (b.full?.url && b.full.chapters?.length) {
    return b.full.chapters.map((c) => ({ id: c.id, url: b.full.url, start: c.start, end: c.end, ...label(c.id) }));
  }
  const segs = [];
  const add = (seg, id = seg?.id) => {
    if (seg?.audio?.url) segs.push({ id: seg.id, url: seg.audio.url, seconds:seg.audio.seconds, group:id, ...label(id) });
  };
  const parts = (seg) => seg?.parts?.forEach((part) => add(part, seg.id));
  add(b.intro);
  add(b.drive);
  const stories = b.stories.filter((s) => s.audio?.url);
  const lastSports = stories.findLastIndex((s) => s.cat === 'sports');
  const after = b.scoreboard?.audio?.url ? (lastSports < 0 ? stories.length - 1 : lastSports) : -1;
  stories.forEach((story, i) => {
    add(story);
    if (i === after) add(b.scoreboard);
    else if (story.toss?.toStoryId === stories[i + 1]?.id && story.toss?.audio?.url) {
      segs.push({ id: story.toss.id, url: story.toss.audio.url, title: story.headline, kicker: 'Handoff' });
    }
  });
  parts(b.buzz);
  parts(b.spark);
  parts(b.trivia);
  add(b.lightning);
  parts(b.mystery);
  add(b.outro);
  return segs;
}

const progressKey = (key, variant = 'full') => `progress.${key}.${variant}`;
function playbackProgress(key = bkey(), variant = 'full') {
  const p = store.get(progressKey(key, variant), undefined);
  if (p !== undefined) return p;
  const legacy = store.get('progress', null);
  return variant === 'full' && legacy?.date === key ? legacy : null;
}
function savePlayback() {
  if (!['briefing', 'cut'].includes(queueKind) || !queueEdition || !queue[qIndex] ||
      (audio.ended && qIndex === queue.length - 1)) return;
  const time = audio.currentTime + (queue[qIndex].offset||0) - (fullMode ? queue[qIndex].start : 0);
  if (time < 0 || !Number.isFinite(time)) return;
  if (store.get('syncOn',false) && queueVariant==='full' && (audio.paused || Date.now()-(savePlayback.last||0)>90000)) {
    savePlayback.last=Date.now();
    api('/api/studio?slot=progress',{method:'POST',quiet:true,json:{date:queueEdition,id:queue[qIndex].id,time,at:Date.now()}}).catch(()=>{});
  }
  store.set(progressKey(queueEdition, queueVariant), { date: queueEdition, id: queue[qIndex].id, index: qIndex, time, abs: audio.currentTime+(localSource(audio.src)?queue.slice(0,qIndex).reduce((n,x)=>n+(x.seconds||0),0):0), clips: queueKind === 'cut' ? queue.map((clip) => clip.storyId).filter(Boolean) : undefined });
}
function startBriefing(index = 0, offset = 0) {
  if (spoilersHidden()) { playCut('full'); return; }
  cutRequest++;
  $('#playDrive').classList.remove('busy');
  savePlayback();
  queueKind = 'briefing';
  queueVariant = 'full';
  queueEdition = bkey();
  queue = buildQueue().map(q=>({...q,snapshot:findStory(q.storyId)}));
  if (queue.length && !briefing.games?.joke?.punchline) queue.at(-1).bonusJoke=jokeLine(showJoke());
  fullMode = Boolean(queue[0]?.start != null);
  if (!queue.length) { toast('No audio in this show yet'); return; }
  playAt(Math.max(0, Math.min(index, queue.length - 1)), offset);
}

function seekTo(t) {
  if (audio.readyState >= 1) { audio.currentTime = t; return; }
  audio.addEventListener('loadedmetadata', () => { audio.currentTime = t; }, { once: true });
}

function showSegment(i) {
  const seg = queue[i]; if (!seg) return;
  $('#player').hidden = false; document.body.classList.add('has-player');
  radioLibrary();
  $('#playerKicker').textContent = queueKind === 'single' ? seg.kicker : `${seg.kicker}, ${i + 1} of ${queue.length}`;
  $('#playerTitle').textContent = seg.title;
  $('#rateSegment').setAttribute('aria-label', `Rate this segment, ${seg.title}`);
  updateMediaSession(seg);
  if (!$('#car').hidden) renderCar();
  $$('[data-listen]').forEach((btn) => btn.classList.toggle('playing', btn.dataset.listen === seg.storyId));
}

function playAt(i, offset = 0) {
  if (queueKind !== 'cut') { cutRequest++; $('#playDrive').classList.remove('busy'); }
  qIndex = i; lastChapter = i;
  const seg = queue[i]; if (!seg) return;
  if(activeClip!==seg) releaseClip(activeClip);
  activeClip=seg;
  const source=seg.localUrl||seg.url;
  if (!audio.src || audio.src !== source) audio.src = source;
  if(seg.localUrl) offset=Math.max(0,offset-seg.offset);
  prepareFollowingClip();
  audio.playbackRate = speed;
  seekTo((fullMode && queueKind === 'briefing' ? seg.start : 0) + offset);
  audio.play().catch(() => {});
  showSegment(i);
}

function chapterAt(t) {
  for (let i = queue.length - 1; i >= 0; i--) if (t + 0.05 >= queue[i].start) return i;
  return 0;
}
function storyCat(id) { return briefing?.stories?.find((s) => s.id === id)?.cat; }
function next() {
  if (qIndex < queue.length - 1) {
    const seg = queue[qIndex];
    if (['briefing', 'cut'].includes(queueKind) && seg.storyId) {
      const len = (seg.end ?? audio.duration) - (seg.start ?? 0);
      const into = (fullMode ? audio.currentTime - seg.start : audio.currentTime) / (len || 1);
      if (into>=.8) { bump(storyCat(seg.storyId),.5); markHeard(seg.storyId, queueEdition); }
    }
    playAt(qIndex + 1);
  } else audio.pause();
}
// Steering-wheel "back": replays the current story, or goes to the previous one in its first 4 seconds.
function prev() {
  const into = fullMode && queueKind === 'briefing' ? audio.currentTime - queue[qIndex].start : audio.currentTime;
  if (into > 4 || qIndex === 0) playAt(qIndex); else playAt(qIndex - 1);
}

audio.addEventListener('ended', () => {
  const seg = queue[qIndex];
  if (['briefing', 'cut'].includes(queueKind) && seg?.storyId) markHeard(seg.storyId, queueEdition);
  if (['briefing', 'cut'].includes(queueKind) && !fullMode && qIndex < queue.length - 1) { playAt(qIndex + 1); return; }
  if (seg?.bonusJoke && window.speechSynthesis && !speechSynthesis.speaking) speakOverShow('And one last thing. '+seg.bonusJoke);
  $('#player').classList.remove('is-playing');
  if (['briefing', 'cut'].includes(queueKind) && queueEdition) { store.set(progressKey(queueEdition, queueVariant), null); renderDriveCard(); }
});
audio.addEventListener('play', () => { $('#player').classList.add('is-playing'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; });
audio.addEventListener('pause', () => { savePlayback(); $('#player').classList.remove('is-playing'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; });
audio.addEventListener('error', () => { if (audio.src) toast('Audio didn’t load. Check your connection.'); const current=queue[qIndex];
  if(current?.localUrl){releaseClip(current);playAt(qIndex);return;}
  if(current && !current.retried && navigator.onLine && !audio.ended) {
    current.retried=true;
    const offset=Math.max(0,audio.currentTime-(current.start||0));
    setTimeout(()=>{if(queue[qIndex]===current && audio.error){audio.load();playAt(qIndex,offset);}},1500);
  } });
audio.addEventListener('timeupdate', () => {
  const t = audio.currentTime;
  let segStart = 0, segEnd = audio.duration || 0;
  if (fullMode && queueKind === 'briefing') {
    const ci = chapterAt(t);
    if (ci !== lastChapter) {
      if (queue[lastChapter]?.storyId && ci === lastChapter+1 && !audio.seeking && Math.abs(t-queue[lastChapter].end)<1.5) { markHeard(queue[lastChapter].storyId, queueEdition); bump(storyCat(queue[lastChapter].storyId), 0.5); }
      lastChapter = ci; qIndex = ci; showSegment(ci);
    }
    segStart = queue[ci].start; segEnd = queue[ci].end;
  }
  const d = segEnd - segStart;
  $('#playerBar').style.width = d > 0 ? `${Math.min(100, ((t - segStart) / d) * 100)}%` : '0';
  if (Math.round(t) % 5 === 0) { savePlayback(); updateDriveProgress(); }
  // The car's progress bar shows this story, not the whole half hour.
  const chap = fullMode && queueKind === 'briefing' ? { start: segStart, len: segEnd - segStart } : { start: 0, len: audio.duration };
  if ('mediaSession' in navigator && chap.len > 0 && navigator.mediaSession.setPositionState && Math.round(t * 2) % 2 === 0) {
    try { navigator.mediaSession.setPositionState({ duration: chap.len, playbackRate: audio.playbackRate, position: Math.max(0, Math.min(t - chap.start, chap.len)) }); } catch {}
  }
  if (!$('#car').hidden) updateCar(t, chap);
});
function updateDriveProgress() {
  const p = playbackProgress();
  const total = briefing?.full?.seconds||briefing?.totalSeconds;
  $('#driveFill').style.width = p && briefing && p.date === bkey() && total ? `${Math.min(100, ((p.abs || 0) / total) * 100)}%` : '0';
}

// What CarPlay, the lock screen and Bluetooth show: the story, its section and
// host, where it sits in the show, and its photo (or the section's artwork).
function updateMediaSession(seg) {
  if (!('mediaSession' in navigator)) return;
  const s = seg.storyId ? findStory(seg.storyId) : null;
  const art = s ? `/icons/art/${s.cat || 'top'}.jpg` : `/icons/art/${['intro', 'drive', 'lightning', 'outro'].includes(seg.id) ? seg.id : 'intro'}.jpg`;
  const n = queue.length;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: seg.title,
    artist: queueKind === 'single' ? 'Plugged In' : `${seg.kicker}, ${qIndex + 1} of ${n}`,
    album: queueKind === 'single' ? 'Plugged In' : `Plugged In, ${briefing?.when || ''}`,
    artwork: [...(s?.image ? [{ src: s.image, sizes: '800x800' }] : []), { src: art, sizes: '600x600', type: 'image/jpeg' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
  });
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const set = (a, h) => { try { ms.setActionHandler(a, h); } catch {} };
  set('play', () => audio.play());
  set('pause', () => audio.pause());
  set('nexttrack', next);
  set('previoustrack', prev);
  set('seekbackward', (e) => { audio.currentTime = Math.max(0, audio.currentTime - (e.seekOffset || 15)); });
  set('seekforward', (e) => { audio.currentTime = Math.min(audio.duration || 1e9, audio.currentTime + (e.seekOffset || 15)); });
  set('seekto', (e) => { if (e.seekTime != null) audio.currentTime = (fullMode && queueKind === 'briefing' ? queue[qIndex].start : 0) + e.seekTime; });
}

/* ---------------- ticker ---------------- */
// Scores (Houston first) and the latest headlines, refreshed every minute.
function gameChip(g) {
  const [a, h] = g.teams;
  const t = (x) => `<span class="tk-team ${x.hou ? 'hou' : ''} ${g.state === 'post' && x.winner ? 'won' : ''}">${x.rank ? `<sup>${x.rank}</sup>` : ''}${esc(x.abbr || x.name)}${g.state !== 'pre' ? ` <b>${esc(x.score ?? '')}</b>` : ''}</span>`;
  return `<span class="tk-game ${g.state === 'in' ? 'is-live' : ''} ${isUT(g) ? 'fav' : ''}"><em class="tk-league">${esc(g.league)}</em>${t(a)}${t(h)}<span class="tk-status">${esc(g.state === 'pre' ? new Date(g.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }) : g.detail)}</span></span>`;
}
const isUT = (g) => g.teams?.some((t) => /^Texas Longhorns/.test(t.full || ''));
// Longhorns game day: a chip on Today with the kickoff time, live score or final.
function renderGameDay(games) {
  const el = $('#gameDay'); if (!el) return;
  const day = currentHoustonDate();
  const dayOf = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const g = games.filter(isUT).find((x) => x.state === 'in') || games.filter(isUT).find((x) => dayOf(x.date) === day);
  if (!g) { el.hidden = true; return; }
  const ut = g.teams.find((t) => /^Texas Longhorns/.test(t.full || '')); const opp = g.teams.find((t) => t !== ut);
  const vs = `${ut.home ? 'vs' : 'at'} ${opp?.name || opp?.full || ''}`;
  const sport = g.league === 'CFB' ? '' : g.league === 'NCAAW' ? ' (women’s hoops)' : ' (hoops)';
  const hide = spoilersHidden();
  el.innerHTML = g.state === 'pre'
    ? `<b>Longhorns game day${sport}</b><span>${esc(vs)} at ${esc(new Date(g.date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }))}</span>`
    : hide ? `<b>Longhorns ${g.state === 'in' ? 'playing now' : 'played today'}${sport}</b><span>${esc(vs)} · score hidden</span>`
    : g.state === 'in' ? `<b><i class="live-dot"></i>Longhorns live${sport}</b><span>TEX ${esc(ut.score)}, ${esc(opp?.abbr || '')} ${esc(opp?.score)} · ${esc(g.detail)}</span>`
    : `<b>Longhorns final${sport}</b><span>${ut.winner ? 'Won' : 'Lost'} ${esc(ut.score)}–${esc(opp?.score)} ${esc(vs)}</span>`;
  el.classList.toggle('is-live', g.state === 'in');
  el.hidden = false;
}
$('#gameDay')?.addEventListener('click', () => $('#ticker')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
async function loadTicker() {
  try {
    const d = await (await appRequest('/api/ticker', { cache: 'no-store' })).json();
    if (!d.ok) return;
    const hide = spoilersHidden();
    const all = [...d.games].sort((a, b) => Number(isUT(b)) - Number(isUT(a)));
    renderGameDay(all);
    const games = hide ? all.filter((g) => g.state === 'pre') : all;
    const headlines = visibleStories(d.headlines);
    const upcoming = d.upcoming || [];
    $('#nextGames').hidden = !upcoming.length;
    $('#nextGames').innerHTML = upcoming.length ? `<h2 class="h2">Next games</h2><ul>${upcoming.map((game) =>
      `<li>${esc(game.team)} vs. ${esc(game.opponent)} · ${esc(new Date(game.date).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} CT</li>`).join('')}</ul>` : '';
    const items = [
      ...(games.length ? [`<span class="tk-label">${hide ? 'Upcoming' : 'Scores'}</span>`, ...games.map(gameChip)] : []),
      ...(headlines.length ? ['<span class="tk-label">Headlines</span>'] : []),
      ...headlines.map((h) => `<a class="tk-head" href="${esc(h.link)}" target="_blank" rel="noopener" style="--cat:${CAT_COLOR[h.cat] || 'var(--accent)'}"><i></i>${esc(h.title)}</a>`),
    ];
    if (!items.length) { $('#ticker').hidden = true; return; }
    const html = items.join('<span class="tk-sep" aria-hidden="true"></span>');
    const track = $('#tickerTrack');
    track.innerHTML = `<div class="tk-run">${html}</div><div class="tk-run" aria-hidden="true">${html}</div>`;
    track.style.setProperty('--dur', `${Math.max(30, items.length * 6)}s`);
    const live = games.some((g) => g.state === 'in');
    $('#tickerBadge').classList.toggle('is-live', live);
    $('#tickerBadge').lastChild.textContent = live ? 'Live' : 'Now';
    $('#ticker').hidden = false;
  } catch {}
}
$('#ticker').addEventListener('click', (e) => { if (!e.target.closest('a')) $('#ticker').classList.toggle('paused'); });
setTimeout(loadTicker, 800);
setInterval(() => { if (document.visibilityState === 'visible') loadTicker(); }, 60e3);

/* ---------------- listening lengths ---------------- */
let cutRequest = 0;
const speakText = async text=>({ok:true,url:deviceURL(text)});
function renderListeningLength() {
  let length = store.get('listeningLength', 'full');
  if (!['5', '15', 'full'].includes(String(length))) { length = 'full'; store.set('listeningLength', length); }
  $$('#lengthSeg button').forEach((button) => {
    const active = button.dataset.length === length;
    button.classList.toggle('is-on', active);
    button.setAttribute('aria-pressed', String(active));
  });
}
$$('#lengthSeg button').forEach((button) => button.addEventListener('click', () => {
  store.set('listeningLength', button.dataset.length);
  renderListeningLength();
  if (briefing) renderDriveCard({ resetMeta: true });
  if (button.dataset.length === 'full' && !spoilersHidden()) startBriefing();
  else playCut(button.dataset.length);
}));
renderListeningLength();

async function playCut(length, { resume = false } = {}) {
  if (!briefing) return;
  if (briefing.textOnly) return toast('Reading edition. Voice generation is paused.');
  const request = ++cutRequest;
  const selectedEdition = bkey();
  const hidden = spoilersHidden();
  const variant = `cut.${length}.${hidden ? 'hidden' : 'all'}`;
  const p = resume && playbackProgress(selectedEdition, variant);
  if(length==='full' && hidden && briefing.freeMode){
    const safe=buildQueue().filter(q=>q.group!=='scoreboard' && q.kicker!=='Handoff' && !sportsSpoiler(findStory(q.storyId)||{script:q.url,title:q.title}));
    if(!safe.length)return toast('No spoiler-free audio available.');
    savePlayback();audio.pause();queue=safe;queueKind='cut';queueEdition=selectedEdition;queueVariant=variant;fullMode=false;
    const index=p?safe.findIndex(q=>q.id===p.id):-1;
    return playAt(Math.max(0,index),index>=0?Math.max(0,p.time-3):0);
  }
  const extras = cutExtras(briefing,length==='full'?3600:Number(length)*60*speed,hidden);
  if(length!=='full'&&+length<=10)extras.splice(0,extras.length,...extras.filter(x=>x.id==='drive'));
  if(+length>=20)for(const group of [briefing.spark,briefing.trivia,briefing.mystery,briefing.buzz]){
    if(!group?.parts?.length||group.parts.some(x=>!x.audio?.url||extras.some(y=>y.id===x.id)||(hidden&&sportsSpoiler(x))))continue;
    if([...extras,...group.parts].reduce((n,x)=>n+x.audio.seconds,0)<Number(length)*60*speed*.48)
      extras.push(...group.parts.map(x=>({...x,title:cap(group.id)})));
  }
  const extraTime = extras.reduce((n,x)=>n+x.audio.seconds,0);
  const previouslySelected = p?.clips?.map((id) => briefing.stories.find((story) => story.id === id))
    .filter((story) => story?.audio?.url && (!hidden || !sportsSpoiler(story)));
  const stories = previouslySelected?.length ? previouslySelected : length === 'full' ? visibleStories(briefing.stories).filter((s) => s.audio?.url)
    : editionStories(visibleStories(briefing.stories), Number(length)*speed-extraTime/60, { heard: new Set([...heardSet(),...store.get('heardLog',[]).map(x=>x.id)]), spoilers: hidden });
  if (!stories.length && !extras.length && !headlineText()) { toast('No clips fit. Opening the headline roundup.'); return readHeadlines(); }
  const title = length === 'full' ? 'Full show' : `${length}-minute edition`;
  const daypart = briefing.edition === 'pm' ? 'drive-home' : 'morning';
  const editionName = length === 'full' ? `the spoiler-free ${daypart} edition` : `the ${length}-minute ${daypart} edition`;
  savePlayback();
  audio.pause();
  $('#playDrive').classList.add('busy');
  const backup=stories.length?'':headlineText();
  const [open, close, roundup] = await Promise.all([
    speakText(`You're plugged in. Here's ${editionName}.`),
    speakText(`Before we go, a little comic relief. ${jokeLine(showJoke())} Thanks for listening to Plugged In.`),
    backup?speakText(backup):null,
  ]);
  if (request !== cutRequest) return;
  if (selectedEdition!==bkey()) { $('#playDrive').classList.remove('busy'); return; }
  $('#playDrive').classList.remove('busy');
  const tag = (id, part, url) => ({ id, title:part, kicker:title, url });
  queue = [
    ...(open?.url ? [tag('intro', 'Opening', open.url)] : []),
    ...extras.filter(x=>x.id==='drive').map(x=>tag(x.id,x.title,x.audio.url)),
    ...stories.map((story) => ({ id: story.id, snapshot:story, storyId: story.id, title: story.headline, kicker: story.catLabel || title, url: story.audio.url })),
    ...(roundup?.url?[tag('headlines','From the publishers',roundup.url)]:[]),
    ...extras.filter(x=>x.id!=='drive').map(x=>tag(x.id,x.title,x.audio.url)),
    ...(close?.url ? [tag('outro', 'Sign-off', close.url)] : []),
  ];
  if(!queue.length) return readHeadlines();
  if(!close?.url) queue.at(-1).bonusJoke=jokeLine(showJoke());
  queueKind = 'cut'; queueEdition = selectedEdition; fullMode = false;
  queueVariant = variant;
  const i = p ? queue.findIndex((clip) => clip.id === p.id) : -1;
  playAt(Math.max(0, i), i >= 0 ? Math.max(0, p.time - 3) : 0);
}

/* ---------------- drive card graphics ---------------- */
const cap = (t) => String(t || '').replace(/^./, (c) => c.toUpperCase());
// Small hand-drawn weather icons; the sky words come from the forecast.
function wxIcon(sky = '') {
  const k = sky.toLowerCase();
  const sun = '<circle cx="24" cy="22" r="8" class="wx-sun"/><g class="wx-rays">' + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<line x1="24" y1="8" x2="24" y2="4" transform="rotate(${a} 24 22)"/>`).join('') + '</g>';
  const cloud = (x = 0, y = 0) => `<path class="wx-cloud" transform="translate(${x} ${y})" d="M14 38h22a8 8 0 0 0 0-16 11 11 0 0 0-21-2 8 8 0 0 0-1 18z"/>`;
  const drops = '<g class="wx-rain"><line x1="18" y1="42" x2="16" y2="47"/><line x1="26" y1="42" x2="24" y2="47"/><line x1="34" y1="42" x2="32" y2="47"/></g>';
  const bolt = '<path class="wx-bolt" d="M27 36l-5 8h4l-2 6 7-9h-4l2-5z"/>';
  const flakes = '<g class="wx-snow"><circle cx="18" cy="45" r="1.6"/><circle cx="26" cy="47" r="1.6"/><circle cx="34" cy="45" r="1.6"/></g>';
  const fog = '<g class="wx-fog"><line x1="10" y1="40" x2="38" y2="40"/><line x1="14" y1="45" x2="42" y2="45"/></g>';
  let body;
  if (/thunder/.test(k)) body = cloud(0, -4) + bolt;
  else if (/snow|sleet|freezing/.test(k)) body = cloud(0, -4) + flakes;
  else if (/rain|drizzle|shower/.test(k)) body = cloud(0, -4) + drops;
  else if (/fog/.test(k)) body = cloud(0, -6) + fog;
  else if (/partly|mostly clear/.test(k)) body = `<g transform="translate(-4 -4)">${sun}</g>` + cloud(4, 4);
  else if (/cloud/.test(k)) body = cloud(-4, -2) + cloud(6, 4);
  else body = `<g transform="translate(0 2)">${sun}</g>`;
  return `<svg viewBox="0 0 52 52">${body}</svg>`;
}
// Show the source time even when an episode is playing from an earlier download.
const trafficClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit',
});
function trafficTime(at) {
  const time = Date.parse(at);
  return Number.isFinite(time) ? trafficClock.format(time) : '';
}
function trafficDelay(t) {
  if (t.delayMinutes >= 3) return `${t.delayMinutes} min slower than usual`;
  if (t.mode === 'live' && t.trafficDelayMinutes >= 3) return `${t.trafficDelayMinutes} min above free flow`;
  return '';
}
function planningTime(t, typical) {
  const at = Date.parse(t.mode === 'forecast' ? t.departAt : t.at);
  if (!Number.isFinite(at) || at + 300000 < Date.now()) return '';
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone:'America/Chicago', hour:'2-digit', minute:'2-digit' }).format(at);
  const baseline = typical?.high || (!t.home && hm >= '06:15' && hm <= '06:35' ? 30 : 0);
  const budget = Math.max(t.minutes + commuteBuffer(), baseline);
  return budget > t.minutes ? `Allow ${budget} min ${baseline > t.minutes + commuteBuffer() ? (typical ? 'based on recent trips' : 'based on your usual morning drive') : 'including your buffer'}.` : '';
}
function renderRoute(t, label) {
  if (!t) { $('#driveRoute').hidden = true; return; }
  const delay = Math.max(t.delayMinutes || 0, t.mode === 'live' ? t.trafficDelayMinutes || 0 : 0);
  const level = delay >= 8 || t.incidents?.some((i) => i.delayMin >= 5 || i.kind === 'road closure' || i.kind==='flooding') ? 'bad' : delay >= 3 ? 'slow' : 'ok';
  const inc = t.incidents?.[0];
  const road = t.via?.find((name) => /\b288\b/.test(name));
  const details = [t.at && trafficTime(t.at) ? `Checked ${trafficTime(t.at)}` : '',
    road, t.usesTolls ? 'Tolls' : '', t.arrive && Date.parse(t.mode === 'forecast' ? t.departAt : t.at) + 300000 > Date.now() ? `Arrive ${t.arrive}` : ''].filter(Boolean);
  const conditions = [trafficDelay(t)].filter(Boolean).join(' · ');
  const usual = compareTrafficWithTrips(t, store.get('commuteHistory', []), commuteBuffer());
  const nearby = usual && (usual.low === usual.high ? usual.low : `${usual.low}–${usual.high}`);
  const plan = planningTime(t, usual);
  const comparison = (plan ? `${plan} ` : '') + (usual ? `Your recent trips at this time: ${nearby} min door to door (${usual.count} trips).` : '');
  const incidentDate = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const incidents = (t.incidents || []).map((item) => {
    const end = Date.parse(item.estimatedEnd);
    const location = [item.from, item.to].filter(Boolean).join(' to ');
    const closure = /closure|hazard|crash|flooding|broken-down/.test(item.kind);
    const clearance = closure ? (end > Date.now() ? `Estimated clear: ${incidentDate.format(end)} CT` : 'No current clearance time reported') : '';
    const report = trafficTime(item.reportedAt);
    return `<li><strong>${esc(cap(item.kind))}${item.road ? ` on ${esc(item.road)}` : ''}</strong>
      ${location ? `<span>${esc(location)}</span>` : ''}${clearance ? `<span>${esc(clearance)}</span>` : ''}
      <small>${esc(item.detailSource || 'Route traffic data')}${report ? ` · Reported ${esc(report)}` : ''}</small></li>`;
  });
  $('#driveRoute').className = `route route-${level}`;
  $('#driveRoute').innerHTML = `
    <div class="route-track" aria-hidden="true">
      <span class="route-home"></span>
      <span class="route-line">${inc ? '<span class="route-inc"></span>' : ''}</span>
      <svg class="route-pin" viewBox="0 0 16 22"><path d="M8 0a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8z"/><circle cx="8" cy="8" r="3" fill="var(--surface)"/></svg>
    </div>
    <div class="route-labels"><span>${t.home ? 'Main St' : 'Home'}</span><strong>${esc(t.minutes)} min</strong><span>${t.home ? 'Home' : 'Main St'}</span></div>
    <p class="route-note"><b>${esc(label)}</b>${conditions ? `<strong>${esc(conditions)}</strong>` : ''}</p>
    ${details.length ? `<ul class="route-details">${details.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
    ${comparison ? `<p class="route-comparison">${esc(comparison)}</p>` : ''}
    ${incidents.length ? `<ul class="route-incidents">${incidents.join('')}</ul><a class="route-source" href="https://traffic.houstontranstar.org/roadclosures/" target="_blank" rel="noopener">Houston TranStar incident list</a>` : ''}`;
  $('#driveRoute').hidden = false;
}

let liveTraffic = null;
let trafficRequest = 0;
function houstonNow() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
  return { day: parts.find((x) => x.type === 'weekday').value, hour: Number(parts.find((x) => x.type === 'hour').value) };
}
function trafficWindow() {
  const { day, hour } = houstonNow();
  if (['Sat', 'Sun'].includes(day)) return null;
  if (hour >= 4 && hour < 10) return 'work';
  if (hour >= 13 && hour < 20) return 'home';
  return null;
}
function renderTraffic() {
  const dir = trafficWindow();
  const el = $('#driveTraffic'), car = $('#carTraffic');
  const typical = $('#typicalDrive');
  typical.textContent = dir ? commuteHistoryLine(dir) : '';
  typical.hidden = !typical.textContent;
  const active = liveTraffic?.dir === dir ? liveTraffic : null;
  const trip = active?.trip;
  for (const button of [$('#unlockTraffic'), $('#carUnlockTraffic')]) button.hidden = !active?.locked;
  const fresh = trip && Date.now() - Date.parse(trip.at) < 5 * 60e3;
  if (fresh) {
    const note = `Live at ${trafficTime(trip.at)} · ${trip.minutes} min ${trip.home ? 'home' : 'to work'}${trip.arrive?' · ETA '+trip.arrive:''}`;
    car.textContent = [note, trip.incidents?.[0] ? cap(trip.incidents[0].kind) : ''].filter(Boolean).join(' · ');
    car.classList.toggle('slow', trip.delayMinutes >= 8 || trip.trafficDelayMinutes >= 8 || trip.incidents?.[0]?.kind === 'road closure');
    car.hidden = false;
    el.hidden = true;
    renderRoute(trip, 'Live');
    if (compareTrafficWithTrips(trip, store.get('commuteHistory', []), commuteBuffer())) typical.hidden = true;
    return;
  }
  const unavailable = Boolean(dir && active);
  el.textContent = car.textContent = 'Live traffic unavailable';
  car.classList.remove('slow');
  el.hidden = car.hidden = !unavailable || Boolean(active?.locked);
  const saved = briefing?.drive?.trip;
  const matchingEdition = !dir || Boolean(saved?.home) === (dir === 'home');
  const savedCheck = saved?.mode === 'live' || saved?.departAt === 'now';
  const sameDay = saved && new Date(saved.at).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }) ===
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const forecast = `Forecast for ${trafficTime(saved?.departAt) || (saved?.home ? briefing.drive.leave || 'the drive home' : '6:30 AM')}`;
  renderRoute(!briefing?.weekend && sameDay && matchingEdition ? saved : null, savedCheck ? 'Earlier traffic check' : forecast);
  if (!$('#driveRoute').hidden && compareTrafficWithTrips(saved, store.get('commuteHistory', []), commuteBuffer())) typical.hidden = true;
}

async function loadTraffic() {
  const dir = trafficWindow();
  driveStatus();const request = ++trafficRequest;
  if (!dir) { liveTraffic = null; renderTraffic(); return; }
  const d = await api(`/api/commute${dir === 'home' ? '?dir=home' : ''}`, { quiet: true }).catch(() => null);
  if (request !== trafficRequest || dir !== trafficWindow()) return;
  if (d?.trip && liveTraffic?.dir===dir && liveTraffic.trip) announceChange(liveTraffic.trip,d.trip);
  liveTraffic = { dir, trip: d?.ok ? d.trip : null, locked: Boolean(d?.locked) };
  renderTraffic();
}
for (const selector of ['#unlockTraffic', '#carUnlockTraffic']) {
  $(selector).addEventListener('click', () => askPasscode(loadTraffic));
}
setTimeout(loadTraffic, 1500);
setInterval(() => { if (document.visibilityState === 'visible') loadTraffic(); }, 3 * 60e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadTraffic(); });

/* ---------------- leaving now and commute tracking ---------------- */
function defaultCommute() {
  return trafficWindow() || (houstonNow().hour >= 12 ? 'home' : 'work');
}
function liveCommute(direction, compare = false, quiet = false) {
  const params = new URLSearchParams({ dir: direction, fresh: '1', policy: store.get('routePolicy','') });
  if (compare) params.set('compare', '1');
  return api(`/api/commute?${params}`, { quiet }).catch(() => null);
}
function commuteHistoryLine(direction) {
  const typical = typicalCommute(store.get('commuteHistory', []), direction);
  if (!typical) return '';
  const range = typical.low === typical.high ? `${typical.low}` : `${typical.low}–${typical.high}`;
  return `Your recent trips: typically ${range} min door to door (${typical.count} similar departures).`;
}
const commuteBuffer = () => Math.max(0, Math.min(30, Math.round(Number(store.get('commuteBuffer', 0)) || 0)));
const currentHoustonDate = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const concise = (text, limit = 28) => String(text || '').trim().split(/\s+/).slice(0, limit).join(' ').replace(/[.!?]+$/, '');
let quickRequest = 0;
let quickScript = '';
async function leavingNow() {
  const dialog = $('#quickDialog');
  if (!dialog.open) dialog.showModal();
  const request = ++quickRequest;
  const output = $('#quickText');
  const play = $('#quickPlay');
  play.disabled = true;
  quickScript = '';
  $('#quickUnlock').hidden = true;
  output.textContent = 'Checking traffic and the latest stories…';
  const direction = defaultCommute();
  const isHome = direction === 'home';
  const [route, recent] = await Promise.all([
    liveCommute(direction, false, true),
    api(`/api/briefing?edition=${isHome ? 'pm' : 'am'}`, { quiet: true }).catch(() => null),
  ]);
  let stories = recent?.briefing?.date === currentHoustonDate() && (!isHome || recent.briefing.edition === 'pm')
    ? recent.briefing.stories : [];
  if (!stories.length) {
    const recentLive = await api('/api/live', { quiet: true }).catch(() => null);
    const since = Date.parse(recent?.morningBuiltAt || recent?.briefing?.builtAt) || Date.now() - 12 * 3600e3;
    stories = (recentLive?.items || []).filter((story) => Date.parse(story.published) >= since);
  }
  if (request !== quickRequest) return;
  const trip = route?.ok ? route.trip : null;
  $('#quickUnlock').hidden = !route?.locked;
  const buffer = commuteBuffer();
  const traffic = trip ? `Traffic checked at ${trafficTime(trip.at)}. About ${trip.minutes} minutes ${isHome ? 'from the office to home' : 'to work'}${trip.usesTolls ? ' using toll roads' : ''}${buffer ? `, or ${trip.minutes + buffer} with your parking and walking buffer` : ''}.${trip.incidents?.[0] ? ` ${cap(trip.incidents[0].kind)}${trip.incidents[0].road ? ` on ${trip.incidents[0].road}` : ' on the route'}.` : ''}`
    : route?.locked ? 'Live traffic is locked on this device.' : 'Live traffic is unavailable.';
  const headlines = unheard(visibleStories(stories),store.get('heardLog',[])).filter((s) => !s.newsletter && !s.sources?.some((source) => source.newsletter))
    .sort((a, b) => (Number(b.importance) || 5) - (Number(a.importance) || 5)).slice(0, 2)
    .map((s) => `${concise(s.headline || s.title, 12)}. ${concise(s.update?.change || s.gist, 24)}`.trim().replace(/[.!?]*$/, '.'));
  const news = headlines.length ? ['Here’s what’s new.', ...headlines] : ['There are no newer stories in the briefing yet.'];
  const lines = [traffic, trip && planningTime(trip, compareTrafficWithTrips(trip, store.get('commuteHistory', []), buffer)), commuteHistoryLine(direction), ...news].filter(Boolean);
  quickScript = lines.join(' ');
  output.textContent = lines.join('\n\n');
  play.disabled = false;
}
$('#leavingNow').addEventListener('click', leavingNow);
$('#carLeaving').addEventListener('click', leavingNow);
$('#quickUnlock').addEventListener('click', () => askPasscode(leavingNow));
$('#quickClose').addEventListener('click', () => $('#quickDialog').close());
$('#quickPlay').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  const script = quickScript;
  if (!audio.paused && 'speechSynthesis' in window) {
    speakOverShow(script);
    button.disabled=false;
    $('#quickDialog').close();
    return;
  }
  savePlayback();
  const result = await speakText(script);
  button.disabled = false;
  if (script !== quickScript || !$('#quickDialog').open) return;
  if (!result?.url) {
    if ('speechSynthesis' in window) {
      audio.pause();
      speechSynthesis.cancel();
      speechSynthesis.speak(new SpeechSynthesisUtterance(script));
    } else toast('Audio is unavailable. The update is above.');
    return;
  }
  cutRequest++;
  $('#playDrive').classList.remove('busy');
  queueKind = 'single'; fullMode = false;
  queue = [{ id: 'quick', url: result.url, title: 'Leaving now', kicker: 'Traffic and headlines' }];
  playAt(0);
  $('#quickDialog').close();
});

function renderTracker() {
  const pending = store.get('activeTrip', null);
  const records = store.get('commuteHistory', []);
  const button = $('#trackTrip');
  const dir = $('#commuteDirection');
  if (pending) dir.value = pending.direction;
  dir.disabled = Boolean(pending);
  button.textContent = pending ? 'I’ve arrived' : 'Start trip';
  $('#cancelTrip').hidden = !pending;
  $('#trackerStatus').textContent = pending
    ? `Trip started at ${trafficTime(new Date(pending.startedAt).toISOString())}.${pending.estimate == null ? '' : ` Estimated ${pending.estimate} min with your buffer.`}`
    : 'Record a trip to compare your arrival with the estimate.';
  const recent = records.slice(0, 7);
  $('#tripHistory').innerHTML = recent.length ? `<h3>Recent trips</h3><table class="trip-history"><thead><tr><th>Trip</th><th>Estimate</th><th>Actual</th><th>Difference</th></tr></thead><tbody>${recent.map((row) =>
    `<tr><td>${esc(new Date(row.startedAt).toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }))} · ${row.direction === 'home' ? 'Home' : 'Work'}</td><td>${row.estimate == null ? '—' : `${row.estimate} min`}</td><td>${row.actual} min</td><td>${row.difference == null ? '—' : `${row.difference > 0 ? '+' : ''}${row.difference} min`}</td></tr>`).join('')}</tbody></table>` : '';
}
$('#commuteOpen').addEventListener('click', () => {
  $('#planResult').replaceChildren();
  $('#commuteDirection').value = defaultCommute();
  $('#routePolicy').value = store.get('routePolicy','default');
  $('#commuteBuffer').value = commuteBuffer();
  $('#routeComparison').textContent = '';
  renderTracker();
  $('#commuteDialog').showModal();
});
$('#commuteClose').addEventListener('click', () => $('#commuteDialog').close());
$('#commuteBuffer').addEventListener('change', (event) => {
  store.set('commuteBuffer', event.currentTarget.value);
  event.currentTarget.value = commuteBuffer();
  $('#routeComparison').textContent = '';
});
$('#commuteDirection').addEventListener('change', () => { $('#routeComparison').textContent = ''; });
$('#routePolicy').addEventListener('change', async (e) => {
  const select = e.currentTarget, routePolicy = select.value;
  select.disabled = true;
  const saved = await api('/api/prefs', { method: 'POST', json: { routePolicy } }).catch(() => null);
  select.disabled = false;
  if (!saved?.ok) {
    select.value = store.get('routePolicy','default');
    $('#routeComparison').textContent = 'Route setting not saved. Unlock and try again.';
    return;
  }
  store.set('routePolicy',routePolicy);
  $('#routeComparison').textContent = 'Saved for live traffic and future shows.';
  loadTraffic();
});
$('#compareRoutes').addEventListener('click', async (event) => {
  const button = event.currentTarget, output = $('#routeComparison');
  const direction = $('#commuteDirection').value;
  button.disabled = true; output.textContent = 'Checking both routes…';
  const data = await liveCommute(direction, true);
  button.disabled = false;
  if (direction !== $('#commuteDirection').value || !$('#commuteDialog').open) return;
  if (!data?.ok) { output.textContent = data?.error || 'A route estimate is unavailable.'; return; }
  const routes = [data.trip, data.alternative].filter(Boolean);
  const toll = routes.find((route) => route.usesTolls);
  const free = routes.find((route) => !route.usesTolls);
  const buffer = commuteBuffer();
  const values = [toll && `With tolls ${toll.minutes + buffer} min`, free && `Without tolls ${free.minutes + buffer} min`].filter(Boolean);
  if(toll && free && free.minutes>toll.minutes) {
    const saved=free.minutes-toll.minutes;
    const fee=+store.get('toll',0);
    values.push(saved+' min saved'+(fee>0?' · $'+(fee/saved).toFixed(2)+' per minute at your entered toll':''));
  }
  if (!toll || !free) values.push('No separate comparison route was available.');
  output.textContent = `${values.join(' · ')}${buffer ? ` Includes ${buffer} min for parking and walking.` : ''}`;
});
$('#trackTrip').addEventListener('click', async (event) => {
  const pending = store.get('activeTrip', null);
  if (pending) {
    const entry = arrivalRecord(pending, Date.now());
    if (!entry) { $('#trackerStatus').textContent = 'Log a trip between 1 minute and 4 hours, or cancel it.'; return; }
    store.set('commuteHistory', [entry, ...store.get('commuteHistory', [])].slice(0, 60));
    store.set('activeTrip', null);
    renderTracker();
    renderTraffic();
    return;
  }
  const button = event.currentTarget;
  const direction = $('#commuteDirection').value;
  const startedAt = Date.now();
  const parking = commuteBuffer();
  button.disabled = true;
  const result = await liveCommute(direction, false, true);
  store.set('activeTrip', { direction, startedAt, estimate: result?.trip ? result.trip.minutes + parking : null, parking });
  button.disabled = false;
  renderTracker();
});
$('#cancelTrip').addEventListener('click', () => { store.set('activeTrip', null); renderTracker(); });

/* ---------------- car mode ---------------- */
// Big targets for a phone in a dash mount: back, play, next. Nothing to read twice.
function openCar() {
  if (!queue.length) { if (briefing) startBriefing(resumable()?.index || 0, resumable() ? Math.max(0, resumable().time - 3) : 0); else return; }
  $('#car').hidden = false; document.body.classList.add('car-on');
  renderCar(); try { navigator.wakeLock?.request('screen').then((l) => { openCar.lock = l; }).catch(() => {}); } catch {}
}
function closeCar() { $('#car').hidden = true; document.body.classList.remove('car-on'); try { openCar.lock?.release(); } catch {} }
function renderCar() {
  renderCarSwitch();
  const seg = queue[qIndex]; if (!seg) return;
  const s = seg.storyId ? findStory(seg.storyId) : null;
  $('#carWhere').textContent = queueKind === 'single' ? seg.kicker : `${qIndex + 1} of ${queue.length}, ${seg.kicker}`;
  $('#carTitle').textContent = seg.title;
  $('#carUp').textContent=queue[qIndex+1]?'Next · '+queue[qIndex+1].title:'Last segment';
  $('#car').style.setProperty('--cat', s ? CAT_COLOR[s.cat] || 'var(--accent)' : 'var(--accent)');
  $('#car').classList.toggle('is-playing', !audio.paused);
}
function renderCarSwitch() {
  const button = $('#carSwitchEdition');
  const day = currentHoustonDate();
  const pm = queueEdition.endsWith('-pm');
  const target = pm ? 'am' : 'pm';
  const saved = store.get(`lastBriefing.${target}`, null);
  const available = saved?.date === day || (target === 'pm' && pmReady);
  button.hidden = !available || !['briefing', 'cut'].includes(queueKind) || !queueEdition.startsWith(day);
  button.textContent = pm ? 'Switch to morning show' : 'Switch to drive-home show';
  button.dataset.target = target;
}
$('#carSwitchEdition').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const target = button.dataset.target;
  if (button.hidden || !['am', 'pm'].includes(target)) return;
  const priorKind = queueKind;
  const priorLength = queueVariant.split('.')[1] || 'full';
  savePlayback();
  edition = target;
  let next = store.get(`lastBriefing.${target}`, null);
  if (next?.date !== currentHoustonDate()) next = await loadBriefing();
  if (!next || (next.edition || 'am') !== target) { toast('That show isn’t ready yet.'); return; }
  briefing = prepareEpisode(next);
  const progress = playbackProgress();
  if (priorKind === 'cut' || spoilersHidden()) playCut(priorLength, { resume: true });
  else {
    const index = progress?.id ? buildQueue().findIndex((clip) => clip.id === progress.id) : progress?.index;
    startBriefing(Math.max(0, index || 0), index >= 0 ? Math.max(0, progress.time - 3) : 0);
  }
  loadBriefing();
});
function updateCar(t, chap) {
  $('#carBar').style.width = chap.len > 0 ? `${Math.min(100, ((t - chap.start) / chap.len) * 100)}%` : '0';
  const total = queue.at(-1)?.end;
  $('#carLeft').textContent = queueKind === 'briefing' && fullMode && total ? `${mins(total - t)} min left in the show` : '';
}
$('#pcCar').addEventListener('click', openCar);
$('#carClose').addEventListener('click', closeCar);
$('#carPlay').addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
$('#carPrev').addEventListener('click', prev);
$('#carNext').addEventListener('click', next);
$('#carBack15').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
audio.addEventListener('play', () => $('#car').classList.add('is-playing'));
audio.addEventListener('pause', () => $('#car').classList.remove('is-playing'));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('#car').hidden) navigator.wakeLock?.request('screen').then((l) => { openCar.lock = l; }).catch(() => {}); });

/* ---------------- podcast feed ---------------- */
$('#podcastBtn').addEventListener('click', async () => {
  const d = await api('/api/podcast?info=1');
  if (!d.ok) return;
  if (window.top === window) { location.href = d.apple; return; }
  // Inside the toolbox only a direct tap on a real link may open another app.
  const a = document.createElement('a');
  a.id = 'podcastBtn'; a.className = 'btn'; a.href = d.apple; a.target = '_top'; a.textContent = 'Ready. Tap to open Podcasts';
  $('#podcastBtn').replaceWith(a);
});
$('#podcastCopy').addEventListener('click', async () => {
  const d = await api('/api/podcast?info=1');
  if (!d.ok) return;
  try { await navigator.clipboard.writeText(d.url); toast('Feed link copied'); } catch { prompt('Copy this feed link', d.url); }
});

$('#siriCopy').addEventListener('click', async () => {
  const d = await api('/api/podcast?info=1');
  if (!d.ok) return;
  try { await navigator.clipboard.writeText(d.latest); toast('Siri link copied'); } catch { prompt('Copy this link', d.latest); }
});

$('#pcPlay').addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
$('#pcNext').addEventListener('click', next);
$('#pcPrev').addEventListener('click', prev);
function applySpeed() { audio.playbackRate = speed; $('#pcSpeed').textContent = `${speed}×`; renderSettings(); }
$('#pcSpeed').addEventListener('click', () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; store.set('speed', speed); applySpeed(); });
$('#playDrive').addEventListener('click', () => {
  if (['briefing', 'cut'].includes(queueKind) && queueEdition === bkey() && !audio.paused) { audio.pause(); return; }
  let length = store.get('listeningLength', 'full');
  if (!['5', '15', 'full'].includes(String(length))) { length = 'full'; store.set('listeningLength', length); }
  if (length !== 'full' || spoilersHidden()) { playCut(length, { resume: true }); return; }
  const p = resumable();
  const index=p?buildQueue().findIndex(x=>x.id===p.id):-1;
  if(index>=0) startBriefing(index,Math.max(0,p.time-3)); else startBriefing(0,0);
});
$('#startOver').addEventListener('click', () => { startBriefing(0, 0); store.set(progressKey(bkey()), null); renderDriveCard(); });
// Pick up where she stopped: same day's show, at least 20 seconds in.
function resumable() {
  const p = playbackProgress();
  return p && briefing && p.date === bkey() && (p.abs || 0) > 20 ? p : null;
}
function renderDriveCard({ resetMeta = false } = {}) {
  if (!briefing) return;
  const p = resumable();
  const selected = store.get('listeningLength', 'full');
  if (selected !== 'full' || spoilersHidden()) {
    $('#playDriveMeta').textContent = selected === 'full' ? 'Sports results hidden' : `${selected}-minute edition`;
  } else if (!p && resetMeta) {
    $('#playDriveMeta').textContent = `${mins(briefing.full?.seconds || briefing.totalSeconds)} min with Maya and Theo, ${briefing.stories.length} stories`;
  }
  const total = briefing.totalSeconds || briefing.full?.seconds || 0;
  $('#playDriveLabel').textContent = p && !spoilersHidden() && store.get('listeningLength', 'full') === 'full' ? 'Pick up where you left off' : (briefing.edition === 'pm' ? 'Your drive home' : briefing.weekend ? 'Your weekend show' : 'Morning show');
  if (p && total && !spoilersHidden() && store.get('listeningLength', 'full') === 'full') $('#playDriveMeta').textContent = `${mins(p.abs)} of ${mins(total)} min in, ${mins(total - p.abs)} min to go`;
  $('#startOver').hidden = !p || spoilersHidden() || store.get('listeningLength', 'full') !== 'full';
  if(!briefing.stories.length) $('#playDriveMeta').textContent='Short edition · Publisher headlines available separately';
  if(briefing.textOnly){$('#playDriveLabel').textContent='Reading edition';$('#playDriveMeta').textContent='Voice generation paused';}
  const d = briefing.drive;
  const wx = d?.wx;
  $('#driveCond').hidden = !wx?.drive && !d?.line;
  if (wx?.drive) {
    $('#driveWxIcon').innerHTML = wxIcon(wx.drive.sky);
    $('#driveTemp').textContent = `${wx.drive.temp}°`;
    $('#driveWx').textContent = briefing.edition === 'pm' ? `${cap(wx.drive.sky)} at ${d.leave || 'drive time'}${wx.evening ? `, ${wx.evening.temp}° later tonight` : ''}, ${wx.rainChance}% chance of rain today` : `${cap(wx.drive.sky)} at 6:30, high ${wx.high}°, ${wx.rainChance}% chance of rain`;
  } else { $('#driveWxIcon').innerHTML = wxIcon(''); $('#driveTemp').textContent = ''; $('#driveWx').textContent = d?.line || ''; }
  renderNowWeather();
  renderTraffic();
  $('#driveAlert').textContent = d?.alerts?.length ? d.alerts.map((a) => a.event).join(', ') : '';
  $('#driveAlert').hidden = !d?.alerts?.length;
}

/* ---------------- live weather ---------------- */
// Live conditions (National Weather Service) replace the overnight forecast on the
// card once the morning drive has passed, on weekends, and whenever it's raining now.
let nowWx = store.get('nowWx', null);
const hr12 = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
function renderNowWeather() {
  const w = nowWx;
  if (!w?.now || Date.now() - (w.fetchedAt || 0) > 3 * 3600e3) return;
  const h = new Date().getHours(), m = new Date().getMinutes();
  const beforeDrive = !briefing?.weekend && briefing?.edition !== 'pm' && (h < 6 || (h === 6 && m < 40));
  const wetNow = /rain|shower|drizzle|storm/.test(w.now.sky);
  if (beforeDrive && !wetNow) return;
  const wet = (w.next || []).filter((p) => p.rain >= 40);
  const until = wetNow ? (w.next || []).find((p) => p.rain < 25) : null;
  const ahead = wetNow
    ? (until ? `Drying out around ${hr12(until.hour)}` : 'Rain likely to stick around')
    : wet.length ? `Rain likely around ${hr12(wet[0].hour)} (${wet[0].rain}%)` : 'No rain expected the rest of the day';
  $('#driveCond').hidden = false;
  $('#driveWxIcon').innerHTML = wxIcon(w.now.sky);
  $('#driveTemp').textContent = w.now.temp != null ? `${w.now.temp}°` : '';
  $('#driveWx').textContent = `Now: ${w.now.sky || 'conditions unavailable'}${w.high != null ? `, high ${w.high}°` : ''}. ${ahead}.`;
}
async function loadNowWeather() {
  if (nowWx && Date.now() - (nowWx.fetchedAt || 0) < 10 * 60e3) { renderNowWeather(); return; }
  try {
    const r = await appRequest('/api/weather'); const d = await r.json();
    if (d.ok) { nowWx = { ...d, fetchedAt: Date.now() }; store.set('nowWx', nowWx); renderNowWeather(); }
  } catch {}
}
loadNowWeather();
setInterval(loadNowWeather, 10 * 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadNowWeather(); });

/* ---------------- offline audio ---------------- */
async function cacheAudio(manual = false) {
  if (!briefing || !('caches' in window)) return;
  const urls = [...new Set(buildQueue().map((s) => s.url).filter(u=>!localSource(u)))];
  if(!urls.length && briefing.freeMode){$('#offlineState').textContent='Device edition · Scripts use installed voices. Make an MP3 in AI & usage for a separate file.';return;}
  if(!urls.length){$('#offlineState').textContent='No audio available to download.';return;}
  const editionKey=bkey(),hidden=spoilersHidden();
  $('#offlineMP3').textContent='Cancel recording';
  const el = $('#offlineState');
  try {
    const cache = await caches.open('pi-audio-v1');
    let done = 0, unverified=0;
    for (const url of urls) {
      if(bkey()!==editionKey) return;
      if (!(await cache.match(url))) {
        el.textContent = 'Saving today’s show to this phone…';
        let res = await fetch(url, { mode: 'cors' }).catch(() => null);
        if (!res || !res.ok) res = await fetch(url, { mode: 'no-cors' }).catch(() => null);
        if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
      }
      const hit=await cache.match(url);
      if(hit?.ok)done++;
      else if(hit?.type==='opaque')unverified++;
      if(bkey()!==editionKey) return;
      el.textContent='Downloaded '+done+' of '+urls.length+' audio files';
    }
    if(done!==urls.length){
      el.textContent=unverified?'Some audio could not be verified offline.':'Download incomplete. Retry in You.';
      return;
    }
    el.textContent = 'Full episode saved on this phone';
    for (const req of await cache.keys()) if (!urls.includes(req.url) && !req.url.includes('/speak/') && !req.url.includes(currentHoustonDate())) cache.delete(req);
    if (manual) toast('Today’s show is saved on this phone');
  } catch { el.textContent = 'Download incomplete. Retry in You.'; if (manual) toast('Couldn’t save the show right now'); }
}
function maybeAutoOffline() {
  if (!store.get('autoOffline', true)) { $('#offlineState').textContent = ''; return; }
  const conn = navigator.connection;
  if (conn && (conn.saveData || /cellular/.test(conn.type || ''))) { $('#offlineState').textContent = 'On cellular, so the show streams'; return; }
  cacheAudio(false);
}

/* ---------------- live ---------------- */
let liveRefreshTimer;
let liveRequest = 0;
async function loadLive(refresh = false, attempts = 0) {
  clearTimeout(liveRefreshTimer);
  const request = ++liveRequest;
  const list = $('#liveList');
  if (!live) list.innerHTML = '<div class="skeleton" style="height:110px;margin-top:8px"></div><div class="skeleton" style="height:110px;margin-top:12px"></div>';
  $('#liveRefresh').classList.add('busy');
  try {
    const d = await api(`/api/live${refresh ? '?refresh=1' : ''}`, { quiet: true });
    if (request !== liveRequest) return;
    if (!d.ok) throw new Error(d.error);
    live = d; store.set('liveCache', d);
    if (d.refreshing && attempts < 6) liveRefreshTimer = setTimeout(() => {
      if ($('#view-live.is-active, #view-trending.is-active')) loadLive(false, attempts + 1);
    }, 12000);
  } catch {
    if (request !== liveRequest) return;
    live = live || store.get('liveCache', null);
    if (!live) list.innerHTML = '<p class="hint">The live feed can’t load right now. Pull to refresh when you have signal.</p>';
  } finally { if (request === liveRequest) $('#liveRefresh').classList.remove('busy'); }
  if (live) { renderLive(); renderReddit(); }
}
function renderLive() {
  const lastSeen = store.get('liveSeen', 0);
  const profile=store.get('profile',{});
  const match=(it,str)=>[it.title,it.gist].join(' ').toLowerCase().includes(str.toLowerCase());
  const items = visibleStories(live.items).filter(it=>!(profile.muted||[]).some(m=>m.until>Date.now() && match(it,m.term)))
    .filter(it=>liveFilter==='all'||it.cat===liveFilter||(liveFilter==='following' && (profile.follow||[]).some(t=>match(it,t))));
  const urgent=items.find(x=>x.breaking);
  $('#liveTitle').textContent=urgent?'Live · Breaking':'Live';
  const fresh = items.filter((it) => Date.parse(it.published) > lastSeen).length;
  $('#liveSince').textContent = live.refreshing ? `Refreshing · Last updated ${ago(live.builtAt)}`
    : lastSeen ? `${fresh} new since you last looked` : `Updated ${ago(live.builtAt)}`;
  $('#liveChips').innerHTML = (profile.follow?.length?[['following','Following'],...CATS]:CATS).map(([id, label]) => `<button class="chip ${liveFilter === id ? 'is-on' : ''}" data-cat="${id}" type="button">${label}</button>`).join('');
  $$('#liveChips .chip').forEach((c) => c.addEventListener('click', () => { liveFilter = c.dataset.cat; renderLive(); }));
  $('#liveList').innerHTML = items.map((it, i) => {
    const gist = distinctContext(it.gist, it.title);
    return `<article class="row ${it.image ? '' : 'noimg'}" style="--cat:${CAT_COLOR[it.cat] || 'var(--accent)'}" data-href="${esc(it.link)}" tabindex="0">
      <div class="row-top">
        <div class="row-text">
          <div class="row-tags"><span class="row-cat">${esc(CAT_LABEL[it.cat] || '')}</span>${lastSeen && Date.parse(it.published) > lastSeen ? '<span class="new">New</span>' : ''}</div>
          <h3>${esc(it.title)}</h3>
          ${gist ? `<p>${esc(gist)}</p>` : ''}
        </div>
        ${it.image ? `<div class="row-thumb" style="background-image:${cssUrl(it.image)}"></div>` : ''}
      </div>
      <div class="row-meta"><span class="row-src">${esc(it.outlet)}</span><span class="row-dur">${esc(timeOf(it.published))}</span>
        <span class="row-actions"><button class="mini" data-speak="${i}" type="button" aria-label="Listen">${playSvg}</button></span></div>
    </article>`; }).join('') || '<p class="hint">Nothing new in this section yet.</p>';
  $$('#liveList [data-href]').forEach((el) => el.addEventListener('click', (e) => { if (!e.target.closest('button')) { const it = items.find((x) => x.link === el.dataset.href); if (it) bump(it.cat, 0.5); window.open(el.dataset.href, '_blank', 'noopener'); } }));
  $$('[data-speak]').forEach((btn) => btn.addEventListener('click', (e) => { e.stopPropagation(); speakItem(items[+btn.dataset.speak], btn); }));
  clearTimeout(renderLive._seen);
  if (!live.refreshing) renderLive._seen = setTimeout(() => {
    if ($('#view-live.is-active')) { store.set('liveSeen', Date.parse(live.builtAt) || Date.now()); $('#liveDot').hidden = true; }
  }, 4000);
}
async function speakItem(it, btn) {
  btn.classList.add('busy');
  try {
    const d = await speakText(it.title+'. '+distinctContext(it.gist,it.title));
    if (d.locked) return;
    if (!d.ok) throw new Error(d.error);
    queueKind = 'single'; fullMode = false;
    queue = [{ id: it.id, title: it.title, kicker: `Live from ${it.outlet}`, url: d.url }];
    playAt(0);
    $$('.mini.playing').forEach((b) => b.classList.remove('playing')); btn.classList.add('playing');
  } catch { toast('Couldn’t read that one aloud. Try again in a minute.'); }
  finally { btn.classList.remove('busy'); }
}
$('#liveRefresh').addEventListener('click', () => loadLive(true));
async function checkLiveDot() {
  try {
    const r = await appRequest('/api/live', { cache: 'no-store' }); const d = await r.json();
    if (d.ok) { live = d; store.set('liveCache', d); renderReddit(); const seen = store.get('liveSeen', 0); $('#liveDot').hidden = !(seen && d.items.some((it) => Date.parse(it.published) > seen)); }
  } catch {}
}

/* ---------------- saved ---------------- */
function renderSaved() {
  const list = visibleStories(savedList());
  $('#savedList').innerHTML = list.length
    ? list.map((s) => rowHTML(s, { removable: true })).join('')
    : '<div class="empty"><h2 class="h2">Nothing saved yet</h2><p>Tap the bookmark on any story to keep it here, even after the day’s show changes.</p></div>';
  bindStoryHandles($('#view-saved'));
}

/* ---------------- words ---------------- */
function collectWords(stories, date) {
  const words = store.get('words', []);
  const have = new Set(words.map((w) => w.term.toLowerCase()));
  for (const s of stories) {
    if (s.word?.term && !have.has(s.word.term.toLowerCase())) { words.unshift({ ...s.word, headline: s.headline, date }); have.add(s.word.term.toLowerCase()); }
  }
  store.set('words', words.slice(0, 400));
}
// Spaced practice: a word you get right comes back after 1, 3, 7, 14, then 30 days;
// a miss sends it back to the start so it shows up again soon.
const BOX_DAYS = [0, 1, 3, 7, 14, 30];
const dueWords = (words = store.get('words', [])) => words.filter((w) => (w.due || 0) <= Date.now());
function strengthDots(box = 0) { return `<span class="dots-strength" aria-label="Strength ${box} of 5">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= box ? 'on' : ''}"></i>`).join('')}</span>`; }
/* ---------------- play: riddle, trivia, mystery ---------------- */
function renderGames() {
  // The case plays in the morning show; keep it playable in the evening too.
  const am = store.get('lastBriefing.am', null);
  const g = {...briefing?.games,joke:currentJoke()};
  if (briefing && !g.mystery && am?.date === briefing.date && am?.games?.mystery) g.mystery = am.games.mystery;
  const date = bkey();
  // Editions saved before the challenge shipped still have playable clues.
  if(!g.challenge&&g.truths?.statements?.length===3&&g.trivia?.questions&&g.mystery&&g.word){
    const i=(dayNum()+Number(briefing.edition==='pm'))%3;
    g.challenge={claim:g.truths.statements[i],answer:i!==g.truths.lie,why:i===g.truths.lie?g.truths.explain:g.truths.statements[i],
      a:'pick the road trip playlist',b:'pick every snack stop',theo:'Snacks. You can’t skip the good stops.',maya:'Playlist. Everybody gets one request.'};
  }
  // Play keeps it simple: joke, riddle, five-letter word, mystery and Words.
  g.truths = null; g.trivia = null;
  $('#challenge').hidden = true; $('#headlineGame').hidden = true;
  const box = $('#games');
  const jokeKey=jokeForDay(briefing,currentHoustonDate(),edition).key;
  const out = [];
  if (g.truths) {
    const pick = store.get(`truths.${date}.${g.truths.topic}`, null);
    out.push(`<article class="game game-truths">
      <div class="game-head"><h3>Two truths and a lie</h3></div>
      <p class="game-q">${esc(g.truths.topic)}</p>
      <p class="hint">${pick == null ? 'Tap the one you think is the lie.' : pick === g.truths.lie ? 'You caught it.' : 'Fooled you.'}</p>
      <div class="tt-list">${g.truths.statements.map((t, i) => `<button type="button" class="tt-opt ${pick != null && i === g.truths.lie ? 'lie' : ''} ${pick != null && i !== g.truths.lie ? 'true' : ''} ${pick === i ? 'picked' : ''}" data-tt="${i}" ${pick != null ? 'disabled' : ''}><span>${esc(t)}</span>${pick != null ? `<small>${i === g.truths.lie ? 'Lie' : 'True'}</small>` : ''}</button>`).join('')}</div>
      ${pick != null && g.truths.explain ? `<p class="tt-why">${esc(g.truths.explain)}</p>` : ''}
    </article>`);
  }
  if (g.joke) {
    const shown = store.get(`joke.${jokeKey}`, false);
    const location=briefing?.date===currentHoustonDate() && briefing.games?.joke && !briefing.textOnly
      ? (g.joke.placement==='outro'?'In the closing segment':'In the opening segment') : 'Available on demand';
    out.push(`<article class="game game-joke">
      <div class="game-head"><h3>Joke of the day</h3><button class="mini-listen" type="button" id="hearJoke" aria-label="Hear the joke">${playSvg}</button></div>
      <p class="hint">${location}</p><p class="game-q">${esc(g.joke.setup)}</p>
      ${shown ? `<p class="game-a">${esc(g.joke.punchline)}</p>` : ''}<button class="btn" type="button" id="jokeShow">${shown ? 'Hide punchline' : 'Reveal punchline'}</button>
      ${g.joke.source ? `<p class="hint">From the ${esc(g.joke.source)}</p>` : ''}
    </article>`);
  }
  if (g.riddle) {
    const shown = store.get(`riddle.${date}`, false);
    out.push(`<article class="game game-riddle">
      <div class="game-head"><h3>Today’s riddle</h3><button class="mini-listen" type="button" data-listen="intro" aria-label="Hear it in the show">${playSvg}</button></div>
      <p class="game-q">${esc(g.riddle.q)}</p>
      ${store.get('riddleScore.'+date,null)==null&&!shown?`<form class="studio" id="riddleTry"><input required maxlength="90" aria-label="Riddle answer" placeholder="Your answer" autocomplete="off"><button class="btn btn-ghost">Check answer</button></form>`:'<p class="hint">'+(store.get('riddleScore.'+date,false)?'Correct · 1 point':'Answer revealed · 0 points')+'</p>'}
      ${shown ? `<p class="game-a">${esc(g.riddle.a)}</p>` : ''}<button class="btn" type="button" id="riddleShow">${shown ? 'Hide the answer' : 'Reveal the answer'}</button>
      <p class="hint">Maya asks it at the top of the show and answers it at the end.</p>
    </article>`);
  }
  if (g.trivia?.questions?.length) {
    const st = store.get(`trivia.${date}`, { i: 0, score: 0, done: false, picks: [] });
    const qs = g.trivia.questions;
    let inner;
    if (st.done) inner = `<p class="game-score"><strong>${st.score} of ${qs.length}</strong> ${st.score === qs.length ? 'Perfect. You’re plugged in.' : st.score >= qs.length - 1 ? 'So close.' : 'Tomorrow’s another round.'}</p><button class="link-btn" type="button" id="triviaReset">Play again</button>`;
    else {
      const q = qs[st.i]; const picked = st.picks[st.i];
      inner = `<p class="game-step">Question ${st.i + 1} of ${qs.length}</p><p class="game-q">${esc(q.q)}</p>
        <div class="game-opts">${q.options.map((o, k) => `<button type="button" class="opt ${picked != null ? (k === q.answer ? 'right' : k === picked ? 'wrong' : '') : ''}" data-k="${k}" ${picked != null ? 'disabled' : ''}><span>${'ABCD'[k]}</span>${esc(o)}</button>`).join('')}</div>
        ${picked != null ? `<p class="game-why">${esc(q.why)}</p><button class="btn" type="button" id="triviaNext">${st.i === qs.length - 1 ? 'See my score' : 'Next question'}</button>` : ''}`;
    }
    out.push(`<article class="game game-trivia"><div class="game-head"><h3>Trivia</h3><button class="mini-listen" type="button" data-listen="trivia" aria-label="Hear trivia in the show">${playSvg}</button></div>${inner}</article>`);
  }
  if (g.word?.answer) out.push(wordCard(g.word));
  if (g.mystery) out.push(mysteryCard(g.mystery, date));
  box.innerHTML = out.join('');

  $$('[data-tt]').forEach((b) => b.addEventListener('click', () => { store.set(`truths.${date}.${briefing.games.truths.topic}`, Number(b.dataset.tt)); renderGames(); }));
  $$('[data-wk]').forEach((b) => b.addEventListener('click', () => wordKey(b.dataset.wk)));
  $('#wpHint')?.addEventListener('click', () => { const w = briefing.games.word; const st = wordState(w); st.hint = true; store.set(`word.${bkey()}.${w.answer}`, st); renderGames(); });
  $('#wpGiveUp')?.addEventListener('click', () => { const w = briefing.games.word; const st = wordState(w); st.done = true; store.set(`word.${bkey()}.${w.answer}`, st); renderGames(); });
  if (briefing?.games?.word) loadWords();
  $('#jokeShow')?.addEventListener('click', () => { store.set(`joke.${jokeKey}`, !store.get(`joke.${jokeKey}`, false)); renderGames(); });
  $('#riddleTry')?.addEventListener('submit',e=>{
    e.preventDefault();
    const clean=x=>String(x).toLowerCase().replace(/[^a-z0-9 ]/g,'').trim().replace(/^(a|an|the) /,'');
    if(!clean(e.target.querySelector('input').value))return;
    store.set('riddleScore.'+date,clean(e.target.querySelector('input').value)===clean(g.riddle.a));
    store.set('riddle.'+date,true);renderGames();
  });
  $('#riddleShow')?.addEventListener('click', () => { if(store.get('riddleScore.'+date,null)==null)store.set('riddleScore.'+date,false);store.set(`riddle.${date}`, !store.get(`riddle.${date}`, false)); renderGames(); });
  $$('.game-trivia .opt').forEach((b) => b.addEventListener('click', () => {
    const st = store.get(`trivia.${date}`, { i: 0, score: 0, done: false, picks: [] });
    const k = Number(b.dataset.k); st.picks[st.i] = k; if (k === g.trivia.questions[st.i].answer) st.score++;
    store.set(`trivia.${date}`, st); renderGames();
  }));
  $('#triviaNext')?.addEventListener('click', () => { const st = store.get(`trivia.${date}`); if (st.i >= g.trivia.questions.length - 1) st.done = true; else st.i++; store.set(`trivia.${date}`, st); renderGames(); });
  $('#triviaReset')?.addEventListener('click', () => { store.set(`trivia.${date}`, null); renderGames(); });
  $$('#games [data-accuse]').forEach((b) => b.addEventListener('click', () => { store.set(`accuse.${b.dataset.case}`, Number(b.dataset.accuse)); renderGames(); }));
  $('#hearJoke')?.addEventListener('click',tellJoke);
  $$('#games .mini-listen[data-listen]').forEach((b) => b.addEventListener('click', () => listenTo(b.dataset.listen)));
}
/* ---------------- word puzzle ---------------- */
// Guess the five-letter word in six tries. Green: right spot. Amber: in the word.
let WORDS = null;
async function loadWords() {
  if (WORDS) return WORDS;
  try { const t = await (await fetch('/words5.json')).json(); WORDS = new Set(t.match(/.{5}/g)); } catch { WORDS = new Set(); }
  return WORDS;
}
function scoreGuess(guess, answer) {
  const res = Array(5).fill('miss'), left = {};
  for (let i = 0; i < 5; i++) { if (guess[i] === answer[i]) res[i] = 'hit'; else left[answer[i]] = (left[answer[i]] || 0) + 1; }
  for (let i = 0; i < 5; i++) if (res[i] !== 'hit' && left[guess[i]]) { res[i] = 'near'; left[guess[i]]--; }
  return res;
}
const wordState = (w) => store.get(`word.${bkey()}.${w.answer}`, { guesses: [], cur: '', hint: false, done: false });
function wordCard(w) {
  const st = wordState(w);
  const won = st.guesses.includes(w.answer);
  const rows = Array.from({ length: 6 }, (_, r) => {
    const g = st.guesses[r];
    if (g) { const sc = scoreGuess(g, w.answer); return `<div class="wp-row">${[...g].map((c, i) => `<span class="wp-cell ${sc[i]}">${c}</span>`).join('')}</div>`; }
    const cur = r === st.guesses.length && !st.done ? st.cur : '';
    return `<div class="wp-row${r === st.guesses.length && !st.done ? ' wp-active' : ''}">${Array.from({ length: 5 }, (_, i) => `<span class="wp-cell${cur[i] ? ' typed' : ''}">${cur[i] || ''}</span>`).join('')}</div>`;
  }).join('');
  const keyState = {};
  const rank = { miss: 1, near: 2, hit: 3 };
  st.guesses.forEach((g) => scoreGuess(g, w.answer).forEach((v, i) => { const c = g[i]; if (!keyState[c] || rank[v] > rank[keyState[c]]) keyState[c] = v; }));
  const kb = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row, ri) => `<div class="wp-kr">${[...row].map((c) => `<button type="button" class="wp-k ${keyState[c] || ''}" data-wk="${c}">${c}</button>`).join('')}${ri === 2 ? '<button type="button" class="wp-k wide" data-wk="back" aria-label="Delete">⌫</button>' : ''}</div>`).join('');
  const end = st.done ? `<div class="verdict ${won ? 'win' : ''}"><strong>${won ? `Got it in ${st.guesses.length}.` : `The word was ${w.answer.toUpperCase()}.`}</strong>${w.why ? `<p>${esc(w.why)}</p>` : ''}</div>` : '';
  return `<article class="game game-word">
    <div class="game-head"><h3>Five letters</h3><span class="wp-count">${st.done ? '' : `${6 - st.guesses.length} ${6 - st.guesses.length === 1 ? 'try' : 'tries'} left`}</span></div>
    <div class="wp-grid" aria-label="Your guesses">${rows}</div>
    <p class="wp-msg" id="wpMsg" role="status"></p>
    ${st.done ? end : `${kb}<button class="btn wp-submit" type="button" data-wk="enter" ${st.cur.length === 5 ? '' : 'aria-disabled="true"'}>Check word</button><div class="wp-foot">${st.hint ? `<p class="wp-hint">Hint: ${esc(w.hint)}</p>` : '<button class="link-btn" type="button" id="wpHint">Need a hint?</button>'}<button class="link-btn" type="button" id="wpGiveUp">Show me</button></div>`}
  </article>`;
}
async function wordKey(k) {
  const w = briefing?.games?.word; if (!w?.answer) return;
  const st = wordState(w); if (st.done) return;
  const msg = (t) => { const el = $('#wpMsg'); if (el) { el.textContent = t; clearTimeout(wordKey._t); wordKey._t = setTimeout(() => { el.textContent = ''; }, 1800); } };
  if (k === 'back') st.cur = st.cur.slice(0, -1);
  else if (k === 'enter') {
    if (st.cur.length < 5) return msg('Five letters, please.');
    const words = await loadWords();
    if (words.size && !words.has(st.cur) && st.cur !== w.answer) return msg('Not in the word list.');
    st.guesses.push(st.cur); st.cur = '';
    if (st.guesses.includes(w.answer) || st.guesses.length >= 6) st.done = true;
  } else if (/^[a-z]$/.test(k) && st.cur.length < 5) st.cur += k;
  store.set(`word.${bkey()}.${w.answer}`, st); renderGames();
}
document.addEventListener('keydown', (e) => {
  if (!$('.game-word') || e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(document.activeElement?.tagName || '') || $('dialog[open]')) return;
  if ($('.game-word').closest('[hidden]')) return;
  const k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : e.key.toLowerCase();
  if (k === 'enter' || k === 'back' || /^[a-z]$/.test(k)) { e.preventDefault(); wordKey(k); }
});

function mysteryCard(m, date) {
  const key = m.type === 'case' ? m.id : `minute-${date}`;
  const pick = store.get(`accuse.${key}`, null);
  const solved = m.type === 'minute' ? pick != null : m.final;
  const avatar = (name, i) => `<i class="sus-av sus-${i}">${esc(String(name).trim()[0] || '?')}</i>`;
  const v2 = m.type === 'minute' && m.v === 2;
  const susBtn = (i, name, sub, extra = '') => `<button type="button" class="sus ${pick === i ? 'picked' : ''} ${solved && i === m.culprit ? 'guilty' : ''}" data-accuse="${i}" data-case="${esc(key)}" ${solved ? 'disabled' : ''}>${avatar(name, i)}<span><strong>${esc(name)}</strong><small>${esc(sub)}</small>${extra}</span></button>`;
  const suspects = m.type === 'case'
    ? m.suspects.map((x, i) => susBtn(i, x.name, x.role, `<small class="sus-motive">Motive: ${esc(x.motive)}</small>`)).join('')
    : v2 ? m.suspects.map((x, i) => susBtn(i, x.name, x.who, `<q class="sus-said">${esc(x.statement)}</q>`)).join('')
    : m.suspects.map((x, i) => susBtn(i, x.split(/[—-]/)[0].trim(), x.split(/[—-]/).slice(1).join('-').trim())).join('');
  const paras = (t) => String(t || '').split(/(?<=[.!?])\s+(?=[A-Z])/).reduce((acc, sent) => { const last = acc[acc.length - 1]; if (last && last.split(' ').length < 45) acc[acc.length - 1] = `${last} ${sent}`; else acc.push(sent); return acc; }, []).map((x) => `<p class="case-text">${esc(x)}</p>`).join('');
  const chapters = m.type === 'case' ? m.chapters.map((c, i) => `<details class="chapter" ${i === m.chapters.length - 1 ? 'open' : ''}><summary><span>Day ${i + 1}</span>${esc(c.title)}</summary>${paras(c.text)}<p class="clue">Clue: ${esc(c.clue)}</p></details>`).join('')
    : v2 ? `${paras(m.scene)}` : paras(m.text);
  const clues = v2 ? `<h5>Clues</h5><ol class="case-clues">${m.clues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol><p class="case-q">${esc(m.question)}</p>` : '';
  const verdict = solved ? `<div class="verdict ${pick === m.culprit ? 'win' : ''}"><strong>${pick == null ? 'The answer' : pick === m.culprit ? 'You cracked it.' : 'Not this time.'}</strong><p>${esc(m.type === 'case' ? m.solution || m.reveal : m.reveal)}</p>${m.tell ? `<p class="verdict-tell"><b>The giveaway:</b> ${esc(m.tell)}</p>` : ''}</div>`
    : `<p class="hint">${pick != null ? 'Accusation locked in. The reveal comes on the last day.' : m.type === 'case' ? 'Pick who you think did it. You can change your mind until the reveal.' : 'Pick who did it to see the answer.'}</p>`;
  return `<article class="game game-case">
    <div class="game-head"><h3>${m.type === 'case' ? 'The case' : m.murder ? 'Murder mystery' : 'Two-minute mystery'}</h3><button class="mini-listen" type="button" data-listen="mystery" aria-label="Hear it in the show">${playSvg}</button></div>
    <h4 class="case-title">${esc(m.title)}</h4>
    ${m.type === 'case' ? `<div class="case-days">${Array.from({ length: m.days }, (_, i) => `<i class="${i < m.day ? 'on' : ''}"></i>`).join('')}<span>Day ${m.day} of ${m.days}</span></div><p class="case-setting">${esc(m.victim)}</p>` : ''}
    ${chapters}
    <h5>Suspects</h5><div class="suspects">${suspects}</div>
    ${clues}
    ${verdict}
  </article>`;
}

function renderWords() {
  renderGames();
  // Everyday words picked up from the old dictionary matcher don't belong here.
  let words = store.get('words', []);
  const kept = words.filter((w) => !/^Webster’s historical definition/.test(w.definition || ''));
  if (kept.length !== words.length) { words = kept; store.set('words', kept); }
  const due = dueWords(words).length;
  const mastered = words.filter((w) => (w.box || 0) >= 5).length;
  $('#wordsCount').textContent = `${words.length} collected${mastered ? `, ${mastered} mastered` : ''}`;
  $('#quizBtn').disabled = words.length < 4;
  $('#quizBtn').textContent = words.length < 4 ? 'Quiz me' : due ? `Practice ${due}` : 'Quiz me';
  $('#wordList').innerHTML = words.map((w) => `<li class="word-item"><div class="term">${esc(w.term)} ${strengthDots(w.box)}</div><p class="def">${esc(w.definition)}</p>${w.inContext ? `<p class="ctx">“${highlightWord(w.inContext, w.term)}”</p>` : ''}<div class="from">${esc(new Date(w.date + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}, from “${esc(w.headline)}”</div></li>`).join('') || '<div class="empty"><h2 class="h2">No words yet</h2><p>Each story in the show teaches one level-up word. They collect here.</p></div>';
}
function grade(term, right) {
  const words = store.get('words', []);
  const w = words.find((x) => x.term === term); if (!w) return;
  w.box = right ? Math.min(5, (w.box || 0) + 1) : 0;
  w.due = right ? Date.now() + BOX_DAYS[w.box] * 86400e3 : Date.now() + 10 * 60e3;
  store.set('words', words);
}
let quizScore = 0, quizN = 0, quizLast = '';
function quizQuestion() {
  const words = store.get('words', []);
  if (words.length < 4) return;
  const due = dueWords(words).filter((w) => w.term !== quizLast);
  // Due words first (oldest first); when nothing is due, the weakest words.
  const answer = due.length ? due.sort((a, b) => (a.due || 0) - (b.due || 0))[0]
    : [...words].filter((w) => w.term !== quizLast).sort((a, b) => (a.box || 0) - (b.box || 0) || Math.random() - 0.5)[0];
  quizLast = answer.term;
  const others = words.filter((w) => w.term !== answer.term).sort(() => Math.random() - 0.5).slice(0, 3);
  const opts = [answer, ...others].sort(() => Math.random() - 0.5);
  const left = Math.max(0, due.length - 1);
  const q = $('#quiz'); q.hidden = false;
  q.innerHTML = `<div class="q">Which word means…</div><div class="prompt">${esc(answer.definition)}</div>
    <div class="opts">${opts.map((o) => `<button class="opt" type="button" data-t="${esc(o.term)}">${esc(o.term)}</button>`).join('')}</div>
    <div class="qfoot"><span>${quizScore} of ${quizN} right${due.length ? `, ${left} more to practice` : ', all caught up'}</span><button class="btn btn-small btn-ghost" id="quizDone" type="button">Done</button></div>`;
  $$('.opt', q).forEach((b) => b.addEventListener('click', () => {
    quizN++; const right = b.dataset.t === answer.term; if (right) quizScore++;
    grade(answer.term, right);
    $$('.opt', q).forEach((x) => { x.disabled = true; if (x.dataset.t === answer.term) x.classList.add('right'); });
    if (!right) b.classList.add('wrong');
    setTimeout(quizQuestion, right ? 900 : 1800);
  }));
  $('#quizDone').addEventListener('click', () => { q.hidden = true; renderWords(); });
}
$('#quizBtn').addEventListener('click', () => { quizScore = 0; quizN = 0; quizQuestion(); });

/* ---------------- settings ---------------- */
const WEEKEND = [['light', 'Light, 10 stories'], ['full', 'Same as weekdays'], ['off', 'Off']];
const LEAVE = ['15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30'];
const fmtLeave = (t) => { const [h, m] = t.split(':').map(Number); return `${h - 12}:${String(m).padStart(2, '0')}`; };
function renderSettings() {
  const lv = store.get('homeTime', '17:00');
  $('#leaveSeg').innerHTML = LEAVE.map((t) => `<button type="button" class="${lv === t ? 'is-on' : ''}" data-v="${t}">${fmtLeave(t)}</button>`).join('');
  $$('#leaveSeg button').forEach((b) => b.addEventListener('click', () => { store.set('homeTime', b.dataset.v); renderSettings(); savePrefs({ homeTime: b.dataset.v }); }));
  const pmOn = store.get('pmShow', true);
  $('#pmShow').checked = pmOn;
  $('#hideScores').checked = spoilersHidden();
  const wk = store.get('weekend', 'light');
  $('#weekendSeg').innerHTML = WEEKEND.map(([v, l]) => `<button type="button" class="${wk === v ? 'is-on' : ''}" data-v="${v}">${l}</button>`).join('');
  $$('#weekendSeg button').forEach((b) => b.addEventListener('click', () => { store.set('weekend', b.dataset.v); renderSettings(); savePrefs({ weekend: b.dataset.v }); }));
  const sc = interests().scores;
  const max = Math.max(4, ...Object.values(sc).map(Math.abs));
  $('#mixList').innerHTML = Object.keys(CAT_LABEL).map((c) => {
    const v = sc[c] || 0; const w = Math.round((Math.abs(v) / max) * 50);
    const word = v >= 4 ? 'More' : v <= -4 ? 'Less' : 'Even';
    return `<li><span>${CAT_LABEL[c]}</span><span class="mix-bar" style="--cat:${CAT_COLOR[c]}"><i style="${v >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`}"></i></span><span class="mix-word">${word}</span></li>`;
  }).join('');
  const unlocked = Boolean(store.get('key', ''));
  $('#lockState').textContent = unlocked ? 'This phone is unlocked.' : 'Locked. Enter your passcode to change settings or rebuild the show.';
  $('#lockBtn').textContent = unlocked ? 'Lock this phone' : 'Enter passcode';
  renderAlerts();
  const c = store.get('count', 14);
  $('#countSeg').innerHTML = COUNTS.map(([n, l]) => `<button type="button" class="${c === n ? 'is-on' : ''}" data-c="${n}">${l}</button>`).join('');
  $$('#countSeg button').forEach((b) => b.addEventListener('click', () => { store.set('count', +b.dataset.c); renderSettings(); savePrefs({ count: +b.dataset.c }); }));
  $('#speedSeg').innerHTML = SPEEDS.map((s) => `<button type="button" class="${speed === s ? 'is-on' : ''}" data-s="${s}">${s}×</button>`).join('');
  $$('#speedSeg button').forEach((b) => b.addEventListener('click', () => { speed = +b.dataset.s; store.set('speed', speed); applySpeed(); }));
  $('#autoOffline').checked = store.get('autoOffline', true);
}
async function savePrefs(patch) {
  try {
    const d = await api('/api/prefs', { method: 'POST', json: patch });
    if (d.locked) return;
    if (!d.ok) throw new Error();
    toast('Saved. Starts with the next show.');
  } catch { toast('That setting didn’t save. Try again.'); }
}
async function loadPrefs() {
  try { const d = await api('/api/prefs', { quiet: true }); if (d.ok) { store.set('routePolicy', d.prefs.routePolicy || 'default'); store.set('count', d.prefs.count); store.set('weekend', d.prefs.weekend || 'light'); store.set('homeTime', d.prefs.homeTime || '17:00'); store.set('pmShow', d.prefs.pmShow !== false); renderSettings(); } } catch {}
}
$('#hideScores').addEventListener('change', (event) => {
  store.set('hideScores', event.currentTarget.checked);
  cutRequest++;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  queue = [];
  queueKind = null;
  $('#playDrive').classList.remove('busy');
  $('#player').hidden = true;
  document.body.classList.remove('has-player');
  renderToday({});
  if (live) renderLive();
  renderSaved();
  loadTicker();
});
$('#lockBtn').addEventListener('click', () => { if (store.get('key', '')) { store.set('key', ''); renderSettings(); toast('Locked'); } else askPasscode(); });
$('#mixReset').addEventListener('click', async () => { store.set('interests', { scores: {}, day: dayNum() }); renderSettings(); const d = await api('/api/prefs', { method: 'POST', json: { resetInterests: true } }); if (d.ok) toast('Your mix is back to even'); });

/* ---------------- morning alerts (web push) ---------------- */
function b64ToBytes(b64) { const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, (c) => c.charCodeAt(0)); }
async function pushSub() { try { const reg = await navigator.serviceWorker.ready; return await reg.pushManager.getSubscription(); } catch { return null; } }
async function renderAlerts() {
  const btn = $('#alertsBtn'); const msg = $('#alertsState');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    msg.textContent = 'On iPhone, alerts work once Plugged In is added to your Home Screen (Share → Add to Home Screen) and opened from there.';
    btn.hidden = true; $('#alertsTest').hidden = true; return;
  }
  const sub = await pushSub();
  btn.hidden = false; btn.textContent = sub ? 'Turn off alerts' : 'Turn on alerts';
  $('#alertsTest').hidden = !sub;
  msg.textContent = sub ? 'On. You’ll get a notification when each show is ready, and if something’s wrong with it.' : 'Off. Turn these on to hear when your show is ready.';
  // If the server lost this phone, quietly sign it back up.
  if (sub && store.get('key', '')) {
    const info = await appRequest('/api/push', { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (info?.ok && info.devices === 0) api('/api/push', { method: 'POST', json: { subscription: sub.toJSON() }, quiet: true }).catch(() => {});
  }
}
$('#alertsBtn').addEventListener('click', async () => {
  const sub = await pushSub();
  if (sub) { await api('/api/push', { method: 'POST', json: { unsubscribe: sub.endpoint } }); await sub.unsubscribe(); renderAlerts(); toast('Alerts off'); return; }
  if (!store.get('key', '')) { askPasscode(); return; }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('Notifications are blocked. Allow them in Settings → Notifications → Plugged In.'); return; }
  try {
    const { publicKey } = await (await appRequest('/api/push', { cache: 'no-store' })).json();
    if (!publicKey) throw new Error('Alerts aren’t set up on the server yet.');
    const reg = await navigator.serviceWorker.ready;
    const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
    const d = await api('/api/push', { method: 'POST', json: { subscription: s.toJSON() } });
    if (!d.ok) throw new Error(d.error || 'Couldn’t save this phone.');
    toast('Alerts on. A test notification is on its way.');
  } catch (e) { toast(e.message || 'Couldn’t turn on alerts.'); }
  renderAlerts();
});
$('#alertsTest').addEventListener('click', async () => { const d = await api('/api/push', { method: 'POST', json: { test: true } }); toast(d.ok && d.sent ? 'Test sent' : 'The test didn’t send. Turn alerts off and on again.'); });
$('#pmShow').addEventListener('change', (e) => { store.set('pmShow', e.target.checked); savePrefs({ pmShow: e.target.checked }); });
$('#autoOffline').addEventListener('change', (e) => store.set('autoOffline', e.target.checked));
$('#downloadNow').addEventListener('click', () => cacheAudio(true));
async function buildNow(btn) {
  btn.disabled = true; $('#buildMsg').textContent = 'Checking publisher reports and preparing the morning show…';
  try {
    const d = await api('/api/build', { method: 'POST', json: { mode: 'full', count: store.get('count', 14) } });
    if (!d.ok) throw new Error(d.locked ? 'Enter your passcode, then try again.' : d.error);
    if(d.retained){$('#buildMsg').textContent=d.retained;toast(d.retained);await loadBriefing();return;}
    $('#buildMsg').textContent = `Built: ${d.stories} stories, ${mins(d.totalSeconds)} minutes.`;
    toast('Today’s show is ready'); store.set(progressKey(currentHoustonDate()), null);
    await loadBriefing(); showView('today');
  } catch (e) { $('#buildMsg').textContent = e.message || 'The build didn’t finish. Try again in a few minutes.'; loadBriefing(); }
  finally { btn.disabled = false; }
}
$('#buildNow').addEventListener('click', (e) => buildNow(e.currentTarget));
$('#buildNowEmpty').addEventListener('click', (e) => buildNow(e.currentTarget));

/* ---------------- boot ---------------- */
applySpeed();
renderSettings();
loadPrefs();
const startView = new URLSearchParams(location.search).get('view');
const remembered = store.get('view', 'today');
showView(startView || (['today', 'live', 'saved', 'words','listen','trending'].includes(remembered) ? remembered : 'today'));
if (location.hash.startsWith('#story-')) history.replaceState(null, '', location.pathname + location.search);
loadBriefing();
setTimeout(checkLiveDot, 2500);
setTimeout(() => syncInterests(), 8000);
setInterval(() => { if (document.visibilityState === 'visible') checkLiveDot(); }, 10 * 60e3);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && briefing && briefing.date !== new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date())) loadBriefing();
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

const segmentOptions = {more:'More like this', less:'Less like this', heard:'Already heard', long:'Too long', confusing:'Confusing', transition:'Bad transition', inaccurate:'Incorrect info', audio:'Audio issue'};
$('#rateDone').onclick = () => $('#rateDialog').close();
$('#rateSegment').onclick = () => {
  const clip = queue[qIndex];
  if (!clip) return;
  const kind = /^(intro|drive|spark|buzz|trivia|mystery|scoreboard|lightning|outro|quick)(?:-|$)/.exec(clip.id)?.[1] || 'story';
  const id = `${queueEdition || bkey()}-${clip.id}`.replace(/[^a-z0-9-]/gi,'').slice(0,80);
  const story = briefing?.stories?.find(s => s.id === clip.id);
  const status = $('#rateStatus');
  $('#rateName').textContent = clip.title;
  status.textContent = '';
  const panel = $('#rateOptions');
  panel.replaceChildren();
  for (const [action,label] of Object.entries(segmentOptions)) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost'; btn.textContent = label;
    btn.onclick = async () => {
      if (panel.inert) return;
      panel.inert = true;
      status.textContent = 'Saving…';
      const result = await api('/api/story-feedback', { method:'POST', quiet:true,
        json: { id, kind: action === 'transition' ? 'handoff' : kind, action } }).catch(() => null);
      panel.inert = false;
      if (result?.locked) { status.textContent = 'Unlock to save feedback.'; askPasscode(() => btn.click()); return; }
      if (!result?.ok) { status.textContent = 'Couldn’t save. Try again.'; return; }
      if (story && ['more','less'].includes(action)) {
        const before = store.get('segmentVote.' + id,0), vote = action === 'more' ? 1 : -1;
        bump(story.cat, (vote-before)*3); store.set('segmentVote.' + id, vote); syncInterests(true);
      }
      status.textContent = `Saved for future shows · ${label}`;
    };
    panel.append(btn);
  }
  $('#rateDialog').showModal();
};

// Radio library. Rows use text nodes so publisher text never becomes markup.
function radioRow(root,title,caption,action) {
  const b=document.createElement('button'),s=document.createElement('small');
  const t=document.createElement('span');t.className='radio-title';t.textContent=title;
  b.type='button';b.className='radio-row';s.textContent=caption||'';b.append(t);if(caption)b.append(s);
  b.disabled=!action;b.onclick=action;root.append(b);
}
function digest(){
  const root=$('#freshList');
  $('#dailyLaugh').hidden=!store.get('showDailyJoke',true);
  if($('#jokeQuestion').textContent!==currentJoke().setup){
    $('#jokeQuestion').textContent=currentJoke().setup;
    $('#answerText').hidden=true;$('#revealDaily').textContent='Reveal punchline';
  }
  root.replaceChildren();
  const fresh=unheard(visibleStories(briefing?.stories),store.get('heardLog',[]))
    .filter(s=>!heardSet().has(s.id)).sort((a,b)=>Number(!!b.update)-Number(!!a.update)||b.importance-a.importance);
  $('#digest').hidden=!fresh.length;
  $('#digest summary').textContent='Since you last listened · '+fresh.length+' unheard';
  fresh.forEach(s=>radioRow(root,s.headline,s.update?.change||s.catLabel,()=>openReader(s)));
}
function radioLibrary() {
  listRecordings();const root=$('#library');
  root.replaceChildren();
  const heading=text=>{const h=document.createElement('h2');h.textContent=text;root.append(h);};
  // Today already shows the episode and its stories; only saved things are listed here.
  const marks=store.get('marks',[]).filter(m=>!spoilersHidden() || m.safe);
  if(marks.length) {
    heading('Bookmarks');
    marks.forEach(m=>radioRow(root,m.title,m.date+' · '+Math.floor(m.time/60)+' min',()=>playArchive(m.date,m.id,m.time)));
  }
  const books=store.get('bookshelf',[]);
  if(books.length){
    heading('Bookshelf');
    books.forEach(book=>radioRow(root,book.title+' · '+book.author,book.read?'Read · tap to return to list':'To read · tap when finished',()=>{
      book.read=!book.read;store.set('bookshelf',books);radioLibrary();
    }));
  }
}
// One card for the show you're looking at, with a plain Morning / Drive home switch.
function renderEpisodeCard(){
  const card=$('#episodeCard'); if(!card) return;
  const pm=briefing?.edition==='pm';
  $$('#listenEdition button').forEach(b=>{
    const on=(b.dataset.ed==='pm')===pm && Boolean(briefing);
    b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',String(on));
    b.onclick=()=>{ if(on) return; edition=b.dataset.ed; loadBriefing(); };
  });
  card.replaceChildren();
  if(!briefing){ card.innerHTML='<p class="episode-meta">Today’s show isn’t ready yet.</p>'; return; }
  const count=visibleStories(briefing.stories).length;
  const mins=Math.ceil((briefing.full?.seconds||briefing.totalSeconds||0)/60);
  const day=new Date(briefing.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  const play=document.createElement('button');
  play.type='button';play.className='episode-play';play.setAttribute('aria-label','Play the full episode');
  play.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
  play.disabled=briefing.textOnly || (!briefing.full?.url && !count);
  play.onclick=()=>startBriefing();
  const text=document.createElement('div');
  const h=document.createElement('p');h.className='episode-title';h.textContent=pm?'Drive home':'Morning show';
  const m=document.createElement('p');m.className='episode-meta';
  m.textContent=[day,mins?mins+' min':'',count?count+(count===1?' story':' stories'):''].filter(Boolean).join(' · ');
  text.append(h,m);card.append(play,text);
  if(!count){
    const note=document.createElement('p');note.className='episode-note';
    note.textContent='No full stories made it into this one. You can hear the publisher headlines instead.';
    const more=document.createElement('button');more.type='button';more.className='link-btn';more.textContent='Hear publisher headlines';more.onclick=readHeadlines;
    card.append(note,more);
  }
}
async function archive(date){
  const day=date.slice(0,10);
  const r=await api('/api/briefing?date='+day+'&edition='+(date.endsWith('-pm')?'pm':'am'),{quiet:true}).catch(()=>null);
  return r?.briefing?.date===day?prepareEpisode(r.briefing):null;
}
function playSingle(q,offset=0) {
  savePlayback();queue=[q];queueKind='single';queueEdition='';fullMode=false;playAt(0,offset);radioLibrary();
}
async function playArchive(date,id,time){
  const b=await archive(date);
  const story=visibleStories(b?.stories).find(x=>x.id===id);
  const c=b?.full?.chapters?.find(c=>c.id===id);
  if(c && b.full.url && !spoilersHidden()) {
    savePlayback();queueKind='briefing';queueEdition=date;queueVariant='full';fullMode=true;
    queue=b.full.chapters.map(x=>{const s=b.stories.find(y=>y.id===x.id);return {...x,url:b.full.url,title:s?.headline||x.id,kicker:date,storyId:s?.id,snapshot:s};});
    playAt(b.full.chapters.indexOf(c),Math.min(time,Math.max(0,c.end-c.start-1)));radioLibrary();
  } else if(story?.audio?.url) playSingle({id,title:story.headline,kicker:date,url:story.audio.url},time);
  else toast('That chapter is unavailable.');
}
$('#archiveDate').value=currentHoustonDate();
$('#archiveLoad').onclick=async()=>{
  const root=$('#archiveResults'),date=$('#archiveDate').value+($('#archiveEdition').value==='pm'?'-pm':'');
  root.textContent='Looking up episode…';
  const b=await archive(date);
  const show=()=>{
    root.replaceChildren();
    const term=$('#archiveSearch').value.trim().toLowerCase();
    if(!term && b?.full?.url && b.full.chapters?.length && !spoilersHidden()) radioRow(root,'Play episode',date,()=>playArchive(date,b.full.chapters[0].id,0));
    visibleStories(b?.stories).filter(s=>[s.headline,s.gist].join(' ').toLowerCase().includes(term)).forEach(s=>radioRow(root,s.headline,s.catLabel,()=>s.audio?.url?playArchive(date,s.id,0):openReader({...s,episodeDate:date})));
    if(!root.children.length) root.textContent=b?'No matching stories.':'No episode available for this date.';
  };
  $('#archiveSearch').oninput=show;show();
};
$('#bookmark').onclick=()=>{
  const q=queue[qIndex];
  if(!q || !queueEdition || queueKind==='single' || (!q.storyId && !fullMode)) return toast('Play a show chapter first.');
  store.set('marks',[{id:q.id,title:q.title,date:queueEdition,time:Math.max(0,audio.currentTime-(q.start||0)),safe:!!q.snapshot&&!sportsSpoiler(q.snapshot)},...store.get('marks',[])].slice(0,60));
  radioLibrary();toast('Bookmark saved');
};
$('#syncResume').onclick=async()=>{
  if(!store.get('syncOn',false)) return toast('Turn on playback sync under You on both devices.');
  const r=await api('/api/studio?slot=progress').catch(()=>null);
  const p=r?.value;
  if(p?.date) playArchive(p.date,p.id,Math.max(0,p.time-3));else toast('No synced position yet.');
};
let sleepTimer,sleepUntil=0;
$('#sleep').onchange=e=>{
  clearTimeout(sleepTimer);
  const minutes=Number(e.target.value);
  sleepUntil=minutes?Date.now()+minutes*60000:0;
  $('#sleepStatus').textContent=minutes?'Stops at '+trafficTime(new Date(sleepUntil).toISOString()):'';
  if(minutes) sleepTimer=setTimeout(checkSleep,minutes*60000);
};
function checkSleep(){
  if(sleepUntil && Date.now()>=sleepUntil){
    sleepUntil=0;audio.pause();window.speechSynthesis?.cancel();$('#sleep').value='0';$('#sleepStatus').textContent='Sleep timer ended';
  }
}
audio.addEventListener('timeupdate',checkSleep);
$('#fit').onclick=async e=>{
  const button=e.currentTarget;
  if(!briefing) return toast('The show is still loading.');
  button.disabled=true;
  const dir=defaultCommute(),r=await liveCommute(dir,false,true);
  if(r?.locked){button.disabled=false;askPasscode(()=>button.click());return;}
  button.disabled=false;
  if(!r?.trip?.minutes) return toast('A current drive time is needed.');
  const length=Math.max(2,r.trip.minutes);
  toast('Fitting available chapters into '+length+' minutes');
  await playCut(String(length));radioLibrary();
};
function speakOverShow(text){
  const speech=window.speechSynthesis;
  if(!speech || (speech.speaking&&!localSource(audio.src))) return;
  if(!localVoices().length)return toast('Choose an installed English voice under You.');
  const q=queue[qIndex],resume=!audio.paused,deadline=sleepUntil;
  if(resume) audio.pause();
  const line=new SpeechSynthesisUtterance(text);
  line.lang='en-US';line.voice=localVoices()[0]||null;
  line.onend=line.onerror=()=>{if(resume && q===queue[qIndex] && audio.paused && !audio.ended && (!deadline || Date.now()<deadline)) audio.play().catch(()=>toast('Tap play to resume'));};
  speech.speak(line);
}
function announceChange(old,trip){
  if(queueKind==='cut' && trip.minutes-old.minutes>=8 && queueEdition===bkey() && !audio.paused){
    const more=editionStories(visibleStories(briefing.stories).filter(s=>!queue.some(q=>q.storyId===s.id)&&!heardSet().has(s.id)),(trip.minutes-old.minutes)*speed);
    if(more.length){
      const button=$('#extendShow');button.hidden=false;button.textContent='Traffic slowed · add '+more.length+' stories';
      const original=queue;
      button.onclick=()=>{
        button.hidden=true;if(original!==queue || audio.ended)return;
        queue.splice(queue.at(-1)?.id==='outro'?queue.length-1:queue.length,0,...more.map(s=>({id:s.id,storyId:s.id,snapshot:s,title:s.headline,kicker:s.catLabel,url:s.audio.url})));
        radioLibrary();toast('Added to your queue');
      };
    }
  }
  if(!store.get('interrupt',false)||audio.paused||document.hidden||old.home!==trip.home) return;
  const closure=x=>x.incidents?.filter(y=>['road closure','flooding'].includes(y.kind)).map(y=>y.kind+' '+(y.road||'')).join(', ')||'';
  if(Math.abs(old.minutes-trip.minutes)<8 && !(closure(trip)&&closure(old)!==closure(trip))) return;
  speakOverShow('Traffic update. '+trip.line+(closure(trip)?'. '+closure(trip):''));
}
$('#planRoute').onclick=async e=>{
  const dir=$('#commuteDirection').value,root=$('#planResult'),button=e.currentTarget;
  const query='&dir='+dir+'&policy='+encodeURIComponent($('#routePolicy').value);
  button.disabled=true;root.textContent='Comparing departure times…';
  const [live,plan]=await Promise.all(['map','plan'].map(k=>api('/api/commute?'+k+'=1'+query,{quiet:true}).catch(()=>null)));
  button.disabled=false;
  if(dir!==$('#commuteDirection').value)return;
  if(live?.locked) {root.textContent='Unlock traffic to compare times.';askPasscode(()=>button.click());return;}
  const rows=[live?.trip,...(plan?.forecast||[])].filter(Boolean);
  if(!rows.length){root.textContent='No route estimates available.';return;}
  const leave=t=>Date.parse(t.mode==='live'?t.at:t.departAt);
  const arrival=t=>leave(t)+t.minutes*60000;
  const best=rows.reduce((a,b)=>arrival(a)<=arrival(b)?a:b);
  const fastest=rows.reduce((a,b)=>a.minutes<=b.minutes?a:b);
  const label=t=>t.mode==='live'?'Now':trafficTime(t.departAt);
  root.innerHTML=`<p>Earliest arrival · <strong>${label(best)}</strong><br>Shortest drive · ${label(fastest)} (${fastest.minutes} min)</p>
    <table><thead><tr><th>Leave</th><th>Drive</th><th>Arrive</th></tr></thead><tbody>${rows.map(t=>`<tr class="${t===best?'best':''}"><td>${label(t)}</td><td>${t.minutes} min${t.usesTolls?' *':''}</td><td>${trafficTime(new Date(arrival(t)).toISOString())}</td></tr>`).join('')}</tbody></table>
    <p class="hint">Checked ${trafficTime(rows[0].at)}. Later times are forecasts. * Tolls. Excludes walking and parking.</p>
    <a href="https://traffic.houstontranstar.org/" target="_blank" rel="noopener noreferrer">Houston TranStar incidents and high water ↗</a>`;
  if(live?.trip?.path?.length>1) plotRoute(root,live.trip);
  for(const report of live?.trip?.nearby||[]) radioRow(root,report.kind+' · '+report.location,'Houston TranStar · nearby, direction unconfirmed · '+report.lanes);
  for(const incident of live?.trip?.incidents||[]) if(incident.kind==='flooding') radioRow(root,'High water reported · '+(incident.road||'route'),'Route alert');
};
function plotRoute(root,trip){
  const pts=trip.path.map(([x,y])=>[x*.87,-y]);
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
  const scale=Math.min(268/(Math.max(...xs)-x||1),146/(Math.max(...ys)-y||1));
  const coords=pts.map(([a,b])=>[16+(a-x)*scale,16+(b-y)*scale]);
  const box=document.createElement('div');root.append(box);
  const draw=part=>{
    const line=part?coords.slice(part.at,part.end+1):coords;
    box.innerHTML=`<p>${esc(trip.via?.join(' · '))}</p><svg viewBox="0 0 300 180" role="img" aria-label="Route overview from green start to orange destination"><polyline points="${coords.join(' ')}" stroke="#788596"/><polyline points="${line.join(' ')}" stroke="${part?'#ff602b':'#4474ee'}"/><circle cx="${coords[0][0]}" cy="${coords[0][1]}" r="6" fill="#11a579" stroke="none"/><circle cx="${coords.at(-1)[0]}" cy="${coords.at(-1)[1]}" r="6" fill="#ff602b" stroke="none"/></svg>`;
  };
  draw();radioRow(root,'Show entire route','Route outline · north up',()=>draw());
  trip.sections?.forEach(s=>radioRow(root,s.kind+(s.delay!=null?' · '+s.delay+' min delay':''),'Highlight section',()=>draw(s)));
}
for(const id of ['commuteDirection','routePolicy']) $('#'+id).addEventListener('change',()=>$('#planResult').replaceChildren());

function displayPrefs(){
  digest();
  freeReport(briefing);driveStatus();showFeatures();
  document.body.classList.toggle('larger',store.get('larger',false));
  const target=store.get('driveFirst',false)?$('#bubbles'):$('#headlineBackup');
  const ids=['editionSeg','drive'];
  const actions=$('#commuteOpen').parentElement;
  target.before(...ids.map(id=>$('#'+id)),actions,$('#offlineState'),$('#digest'));
}
for(const id of ['larger','driveFirst','interrupt','syncOn','toll','levelAudio','showDailyJoke']){
  const el=$('#'+id),prop=id==='toll'?'value':'checked';
  el[prop]=store.get(id,id==='toll'?'':id==='showDailyJoke');
  el.onchange=()=>{store.set(id,el[prop]);displayPrefs();};
}
displayPrefs();
const defaultMix={top:20,houston:20,tech:15,politics:5,money:10,culture:10,sports:10,science:5,good:5};
for(const genre of ['contemporary fiction','romance','speculative fiction','mystery','memoir','poetry','historical fiction','nonfiction']) $('#genre').add(new Option(genre,genre));
function fillMix(profile){
  $('#weights').innerHTML=Object.entries(defaultMix).map(([id,weight])=>{
    const v=Number(profile.mix?.[id]??weight);
    return `<label>${CAT_LABEL[id]||({good:'Good news',science:'Science'})[id]}<input type="range" data-weight="${id}" min="0" max="50" step="1" value="${v}"><output>${v}</output></label>`;
  }).join('');
  $$('[data-weight]').forEach(el=>el.oninput=()=>el.nextElementSibling.value=el.value);
  $('#follow').value=(profile.follow||[]).join(', ');
  $('#muted').value=(profile.muted||[]).filter(m=>m.until>Date.now()).map(m=>m.term).join(', ');
  for(const id of ['moment','genre','mood']) $('#'+id).value=profile[id]??(id.endsWith('imit')?0:'');
  $('#showMood').value=profile.showMood||'balanced';$('#textOnly').checked=!!profile.textOnly;
  $('#pronounce').value=(profile.pronounce||[]).map(x=>x.word+' = '+x.say).join('\n');
}
fillMix(store.get('profile',{}));
$('#mixPanel').ontoggle=async()=>{
  if(!$('#mixPanel').open || $('#studioForm').dataset.dirty) return;
  const data=await api('/api/studio',{quiet:true}).catch(()=>null);
  if(data?.ok && !$('#studioForm').dataset.dirty){fillMix(data.value);store.set('profile',data.value);}
};
$('#studioForm').oninput=e=>e.currentTarget.dataset.dirty='true';
$('#studioForm').onsubmit=async e=>{
  e.preventDefault();
  const split=id=>$('#'+id).value.split(',').map(t=>t.trim()).filter(Boolean).slice(0,20);
  const profile={mix:Object.fromEntries($$('[data-weight]').map(x=>[x.dataset.weight,+x.value])),
    follow:split('follow'),muted:split('muted').map(term=>({term,until:Date.now()+7*86400000})),
    showMood:$('#showMood').value,genre:$('#genre').value,mood:$('#mood').value,moment:$('#moment').value,
    limit:0,costLimit:0,textOnly:$('#textOnly').checked,
    pronounce:$('#pronounce').value.split('\n').map(l=>l.split('=').map(x=>x.trim())).filter(([w,say])=>w&&say&&w.length<=40&&say.length<=60).slice(0,40).map(([word,say])=>({word,say}))};
  if(!Object.values(profile.mix).some(Boolean)) return toast('Keep at least one category.');
  const r=await api('/api/studio',{method:'POST',json:profile,quiet:true}).catch(()=>null);
  if(r?.locked){askPasscode(()=>$('#studioForm').requestSubmit());return;}
  if(r?.ok){store.set('profile',profile);delete $('#studioForm').dataset.dirty;}
  $('#mixStatus').textContent=r?.ok?'Saved for future builds.':r?.error||'Unable to save. Please retry.';
};
$('#ops').ontoggle=async()=>{
  if(!$('#ops').open) return;
  const root=$('#stats'),trips=store.get('commuteHistory',[]).filter(t=>Number.isFinite(t.difference));
  const history=store.get('heardLog',[]).filter(x=>Date.now()-x.at<7*86400e3);
  const stories=briefing?.stories||[],seconds=clip=>clip?.audio?.seconds||0;
  const sports=stories.filter(s=>s.cat==='sports').reduce((n,s)=>n+seconds(s),seconds(briefing?.scoreboard));
  const sources=new Set(stories.flatMap(x=>(x.sources||[]).map(s=>s.name)));
  root.innerHTML=`<p>${history.length} stories heard in seven days · ${store.get('marks',[]).length} bookmarks</p>
    <p>${sources.size} outlets in this show · ${stories.filter(s=>!s.audio?.url).length} stories without clips · ${sports} seconds of sports including scores</p>
    <p>${trips.length?('Average absolute ETA error · '+(trips.reduce((n,t)=>n+Math.abs(t.difference),0)/trips.length).toFixed(1)+' min across '+trips.length+' trips'):'Track a trip to measure ETA accuracy.'}</p>`;
  if(briefing){
    const feeds=briefing.sourceReport||[];
    const errors=feeds.filter(x=>x.error);
    const seconds=briefing.buildSeconds??briefing.diagnostics?.buildSeconds;
    const el=document.createElement('p');
    el.textContent=[seconds?'Build time · '+seconds+' seconds':'', feeds.length?(feeds.length-errors.length)+' of '+feeds.length+' feeds responded':'',errors.length?'Failed · '+errors.map(x=>x.name).join(', '):'',(stories.length-new Set(stories.map(x=>x.headline.trim().toLowerCase())).size)+' repeated headlines'].filter(Boolean).join(' · ');
    root.append(el);
  }
  const r=await api('/api/studio?ops=1').catch(()=>null);
  if(!r?.ok) {root.append('Usage unavailable.');return;}
  const sum=k=>r.runs.reduce((n,x)=>n+x[k],0);
  const cost=x=>x.priced?'$'+x.cost.toFixed(4)+' reported':'Price unavailable';
  const total=document.createElement('p');
  total.textContent=`Today${r.partial?' (partial)':''} · ${sum('calls')} AI calls, ${sum('failed')} failed, ${sum('tokens')} reported tokens, ${sum('characters')} voice characters. ${cost({cost:sum('cost'),priced:sum('priced')})} (${sum('priced')} priced calls).`;
  root.append(total);
  r.runs.sort((a,b)=>b.started-a.started).slice(0,15).forEach(x=>radioRow(root,x.name+' · '+x.calls+' calls · '+cost(x),trafficTime(new Date(x.started).toISOString())+' · '+Math.round(x.ms/1000)+' seconds'));
};

function headlineGame(){
  const root=$('#headlineGame');
  const candidates=visibleStories(briefing?.stories).filter(s=>s.gist&&s.headline);
  root.hidden=candidates.length<3;
  if(root.hidden) return;
  const day=dayNum(),choices=candidates.slice(0,3),answer=choices[day%3];
  const key='match.'+bkey(),choice=store.get(key,null);
  const wins=store.get('matchWins',[]);
  root.innerHTML='<h3>Match the headline</h3><p>'+esc(answer.gist)+'</p>';
  choices.forEach(s=>radioRow(root,s.headline,!choice?'Choose':s===answer?'Answer':s.id===choice?'Your pick':'',choice?null:()=>{
    store.set(key,s.id);
    if(s===answer) store.set('matchWins',[...new Set([...wins,bkey()])].slice(-365));
    headlineGame();
  }));
  const status=document.createElement('p');
  status.textContent=(choice?(choice===answer.id?'Correct! ':'Try the next edition. '):'')+
    (wins.length>=10?'Headline expert':wins.length>=3?'Sharp listener':wins.length?'First win':'First win at 1 correct')+' · '+wins.length+' wins';
  root.append(status);
}

function showJoke(){
  return dailyJoke(briefing?.date||currentHoustonDate(),briefing?.edition==='pm',briefing?.games?.joke);
}
function currentJoke(){return jokeForDay(briefing,currentHoustonDate(),edition).joke;}
function revealDaily(){
  const answer=$('#answerText');
  answer.textContent=currentJoke().punchline;
  answer.hidden=!answer.hidden;
  $('#revealDaily').textContent=answer.hidden?'Reveal punchline':'Hide punchline';
}
async function readAloud(text){
  if(window.speechSynthesis){
    if(speechSynthesis.speaking&&!localSource(audio.src)){speechSynthesis.cancel();return;}
    speakOverShow(text);return;
  }
  const r=await speakText(text);
  if(r?.url) playSingle({id:'bonus',url:r.url,title:'Plugged In',kicker:'On demand'});
  else toast('Audio unavailable. Open the text instead.');
}
function tellJoke(){return readAloud(jokeLine(currentJoke()));}
function headlineText(){
  const cats=new Set();
  const list=unheard(visibleStories(briefing?.sourceHeadlines||[]),store.get('heardLog',[]))
    .filter(x=>x.outlet&&x.title&&!cats.has(x.cat)&&cats.add(x.cat)).slice(0,4);
  return list.length?'From the publishers. '+list.map(x=>x.outlet+' reports, '+x.title).join('. '):'';
}
async function readHeadlines(){
  const text=headlineText();
  if(text)return readAloud(text);
  const list=[],cats=new Set();
  {
    const fresh=await api('/api/live',{quiet:true}).catch(()=>null);
    list.push(...unheard(visibleStories(fresh?.items),store.get('heardLog',[])).filter(x=>x.title && x.outlet && Date.parse(x.published)>Date.now()-12*3600e3 && !cats.has(x.cat)&&cats.add(x.cat)).slice(0,4));
    if(!list.length){toast('No fresh headlines available.');return;}
  }
  return readAloud('From the publishers. '+list.map(x=>x.outlet+' reports, '+x.title).join('. '));
}
$('#revealDaily').onclick=revealDaily;
$('#playDaily').onclick=tellJoke;
$('#headlineBackup').onclick=readHeadlines;

let activeClip,preparedClip;
function releaseClip(clip){
  if(clip?.localUrl){URL.revokeObjectURL(clip.localUrl);delete clip.localUrl;delete clip.offset;}
}
async function prepareFollowingClip(){
  const clip=queue[qIndex+1];
  if(preparedClip!==clip && preparedClip!==activeClip) releaseClip(preparedClip);
  preparedClip=clip;
  if(localSource(clip?.url)||!store.get('levelAudio',false)||queueKind!=='cut'||!clip||clip.localUrl||clip.preparing||
     !window.OfflineAudioContext||navigator.connection?.saveData) return;
  clip.preparing=true;
  try{
    const res=await fetch(clip.url);
    if(!res.ok||Number(res.headers.get('content-length'))>8e6)return;
    const raw=await res.arrayBuffer();
    if(raw.byteLength>8e6||queue[qIndex+1]!==clip)return;
    const context=new OfflineAudioContext(1,1,24000);
    const decoded=await context.decodeAudioData(raw);
    if(queue[qIndex+1]!==clip||decoded.duration>240)return;
    const samples=decoded.getChannelData(0);
    if(decoded.numberOfChannels===2){
      const right=decoded.getChannelData(1);
      for(let i=0;i<samples.length;i++) samples[i]=(samples[i]+right[i])/2;
    }
    const result=levelClip(samples,decoded.sampleRate);
    if(!result)return;
    clip.localUrl=URL.createObjectURL(new Blob([result.buffer],{type:'audio/wav'}));
    clip.offset=result.offset;
  }catch{/* The original MP3 is always available to the player. */}
  finally{clip.preparing=false;}
}

function freeReport(b){
  const node=$('#freeReport');
  if(!node)return;
  node.textContent=b?.freeMode ? (b.studio?.writer?.rewritten?'Written with Gemini Flash ($'+(b.studio.spend?.cost||0).toFixed(2)+' of $'+(b.studio.spend?.cap??3)+' used this month). ':'No AI writing in this show. ')+(b.voice==='fish'?'Recorded with free Fish Audio voices. ':'')+b.stories.filter(s=>s.gist).length+' of '+b.stories.length+' stories have publisher details. '+b.stories.filter(s=>s.sources?.length>1).length+' have additional sources.' :
    'Free mode applies to new shows. Previous recordings stay available.';
}
function loadVoiceChoices(){
  driveStatus();
  for(const id of ['mayaVoice','theoVoice']){
    const el=$('#'+id);el.replaceChildren(new Option('Automatic',''));
    for(const v of localVoices())el.add(new Option(v.name+' · '+v.lang,v.name));
    el.value=store.get(id,'');
    el.onchange=()=>store.set(id,el.value);
  }
}
loadVoiceChoices();
window.speechSynthesis?.addEventListener?.('voiceschanged',loadVoiceChoices);
$('#previewHosts').onclick=()=>{
  savePlayback();audio.pause();queueKind='cut';queueEdition='';queueVariant='preview';fullMode=false;
  queue=[{id:'preview-maya',title:'Maya',kicker:'Voice preview',url:deviceURL('Welcome to Plugged In. I’m Maya. Ready for the drive?')},
    {id:'preview-theo',title:'Theo',kicker:'Voice preview',url:deviceURL('And I’m Theo. I’ve got the music and the short route home.','theo')}];
  playAt(0);
};
$('#makeLocal').onclick=()=>renderLocal(false);
$('#sampleLocal').onclick=()=>renderLocal(true);
function renderLocal(sample){
  const status=$('#localStatus'),btn=$('#makeLocal'),link=$('#localSave');
  const stop=()=>{localWorker?.terminate();localWorker=null;$('#offlineMP3').textContent='Make offline MP3';$('#renderProgress').hidden=true;btn.textContent='Make a Kokoro MP3';};
  if(localWorker){stop();status.textContent='Stopped. Finished clips can be reused.';return;}
  if(!briefing || briefing.textOnly){status.textContent='Select a show and turn off Reading only first.';return;}
  const editionKey=bkey(),hidden=spoilersHidden();
  $('#offlineMP3').textContent='Cancel recording';
  const clips=sample?[{host:'maya',script:'Good morning. You’re plugged in with Maya and Theo.'},{host:'theo',script:'Let’s take a look at your drive.'}]:[briefing.intro,briefing.drive,...visibleStories(briefing.stories).flatMap(s=>spoilersHidden()?[s]:[s,s.toss]),!spoilersHidden()&&briefing.scoreboard,
    ...[briefing.buzz,briefing.spark,briefing.trivia,briefing.mystery].flatMap(s=>s?.parts||[]),briefing.lightning,briefing.outro]
    .filter(c=>c?.script&&(!spoilersHidden()||!sportsSpoiler(c))).map(({script,host,id,headline})=>({script,host,id,headline}));
  if(!clips.length){stop();status.textContent='No script in this edition.';return;}
  if(!sample){
    const route=clips.find(c=>c.id==='drive');
    if(route)route.script='Recorded update from '+trafficTime(briefing.drive.trip?.at||briefing.drive.refreshedAt||briefing.builtAt)+' Central. '+route.script;
  }
  const failed=reason=>{stop();status.textContent='Rendering unavailable. '+(typeof reason==='string'?reason+' ':'')+'Use installed voices or retry on Wi-Fi.';};
  try{
    $('#renderedAudio').pause();$('#renderedAudio').hidden=true;if(link.href)URL.revokeObjectURL(link.href);
    link.hidden=true;btn.textContent='Cancel recording';status.textContent='Preparing the show…';
    localWorker=new Worker('/kokoro-worker.js',{type:'module'});
    localWorker.onerror=failed;
    localWorker.onmessage=({data})=>{
      if(data.error)return failed(data.error);
      if(data.status){status.textContent=data.status;
        if(data.total){const bar=$('#renderProgress');bar.hidden=false;bar.max=data.total;bar.value=data.done;}
        return;}
      stop();link.href=URL.createObjectURL(data.file);link.download='Plugged-In-'+(sample?'sample':editionKey)+'.mp3';link.hidden=false;
      const player=$('#renderedAudio');player.src=link.href;player.hidden=false;
      if(sample){status.textContent='Preview ready.';return;}
      let pos=0;
      const chapters=clips.map((clip,i)=>{
        const start=pos;pos+=data.sizes[i]/8000;
        return {id:clip.id||'clip-'+i,title:clip.headline||clip.script.slice(0,55),storyId:clip.headline?clip.id:undefined,kicker:'Offline · '+editionKey,start,end:pos};
      });
      status.textContent='Saving to this device…';
      persistRecording(data.file,editionKey,chapters,hidden,data.reused).then(()=>{status.textContent='Saved in Library on this device. Use Save MP3 for a permanent copy.';})
        .catch(()=>{status.textContent='Device storage unavailable. Use Save MP3 under You before closing.';});
    };
    localWorker.postMessage(clips);
  }catch{failed();}
};

// Track this browser's API traffic. Never persist query strings or private headers.
function appRequest(path,options){
  const day=currentHoustonDate(), stats=store.get('requests',{});
  const calls=stats.day===day?stats.calls:{};
  const name=path.split('?')[0].split('/').pop();
  calls[name]=(calls[name]||0)+1;
  store.set('requests',{day,calls});
  usagePanel();
  return fetch(path,options);
}
function usagePanel(){
  const root=$('#meterReadout'),stats=store.get('requests',{}),d=briefing?.diagnostics;
  const calls=stats.day===currentHoustonDate()?stats.calls:{};
  const total=Object.values(calls).reduce((a,b)=>a+b,0),limit=store.get('requestLimit',150);
  const files=store.get('recordings',[]);
  const warning=total>=limit*.8;
  const checks=Object.entries(store.get('latestChecks',{})).filter(([key,x])=>x?.checkedAt).map(([key,x])=>key.toUpperCase()+' '+(x.ok?'passed':'needs attention')+' at '+trafficTime(x.checkedAt)+' CT');
  root.textContent=[warning?'Approaching or above your request alert.':'', 'Paid AI disabled for new shows.',
    total+' app requests today, including '+(calls.commute||0)+' traffic and '+(calls.weather||0)+' weather.',
    d?.articleRequests!=null?'This edition · '+d.feedRequests+' feeds, '+d.articleRequests+' article lookups, '+d.reused+' stories reused.':'',
    files.length+' local recordings · '+(files.reduce((n,f)=>n+f.bytes,0)/1e6).toFixed(1)+' MB.',
    'Scheduled tasks include morning builds, drive checks and show repairs.',checks.length?'Latest checks · '+checks.join(' · '):''].filter(Boolean).join(' ');
  if(warning && store.get('requestWarn')!==stats.day){store.set('requestWarn',stats.day);toast('Near your daily app request alert. See You for details.');}
}
$('#requestLimit').value=store.get('requestLimit',150);
$('#requestLimit').onchange=e=>{if(e.target.valueAsNumber>0&&e.target.validity.valid){store.set('requestLimit',e.target.valueAsNumber);usagePanel();}};
function driveStatus(){
  usagePanel();
  const b=briefing, pm=defaultCommute()==='home';
  $('#prepTitle').textContent=pm?'Drive home':'Morning commute';
  const detail=b?.stories.filter(s=>s.gist).length||0;
  const okay=b?.date===currentHoustonDate()&&(!b.freeMode||detail>=(b.edition==='pm'?3:5)&&b.games?.joke?.punchline&&b.games?.mystery?.reveal&&b.games?.trivia?.questions?.length&&b.drive?.script&&(b.drive.wx||b.drive.trip)&&b.intro?.script&&b.outro?.script);
  $('#readiness').textContent=!b?'Waiting for the show.':[
    okay?(b.freeMode?'Script ready':'Show ready'):b.date===currentHoustonDate()?'Partial show':'Earlier edition',
    detail+' detailed stories',b.textOnly?'Reading only':b.full?.url?'Recorded':localVoices().length?localVoices().length+' device voices':'No local English voice detected. Try an offline MP3',
    b.drive?.trip?.at?(Date.now()-Date.parse(b.drive.trip.at)>15*60000?'Older traffic · refresh before leaving · ':'Traffic as of ')+trafficTime(b.drive.trip.at)+' CT':'No traffic timestamp'
  ].join(' · ');
  $('#offlineMP3').disabled=!localWorker&&(!b||b.textOnly||!!b.full?.url);
}
$('#prepare').onclick=async e=>{
  const btn=e.currentTarget,out=$('#prepareResult'),dir=defaultCommute();
  btn.disabled=true;out.textContent='Checking the latest show, roads and weather…';
  try{
    edition=dir==='home'?'pm':'am';
    const [route]=await Promise.all([liveCommute(dir,false,true),loadBriefing(),loadNowWeather()]);
    const t=route?.ok&&Date.now()-Date.parse(route.trip?.at)<15*60000?route.trip:null;
    liveTraffic={dir,trip:t,locked:!!route?.locked};renderTraffic();
    if(!briefing||briefing.date!==currentHoustonDate()||(briefing.edition==='pm')!==(dir==='home')){out.textContent='No current show yet. Use Leaving now for the latest headlines and traffic.';return;}
    const b=briefing,wx=nowWx?.now,minutes=Number(t?.minutes);
    const fresh=wx&&Date.now()-nowWx.fetchedAt<15*60000;
    const road=t&&minutes?'Traffic checked '+(t.at?trafficTime(t.at)+' Central':'just now')+'. About '+minutes+' minutes '+(dir==='home'?'home.':'to work.'):route?.locked?'Unlock live traffic first.':'No current traffic estimate.';
    const weather=fresh&&Number.isFinite(wx.temp)&&wx.sky?'Houston now, '+wx.temp+' degrees. '+wx.sky+'.':'Current weather unavailable.';
    if(b.freeMode&&b.drive){
      const warnings=(b.drive.alerts||[]).map(a=>a.headline||a.event).filter(Boolean);
      const tomorrow=b.edition==='pm'?b.drive.wx?.tomorrow?.high:null;
      const script=[road,weather,...warnings,tomorrow!=null?'Tomorrow’s high is '+tomorrow+' degrees.':''].join(' ');
      b.drive={...b.drive,script,trip:t,audio:undefined};
      prepareEpisode(b);
    }
    const length=!minutes||minutes*speed>=b.totalSeconds/60?'full':String([45,30,20,15,10,5].find(n=>n<=minutes)||5);
    store.set('listeningLength',length);renderListeningLength();renderDriveCard({resetMeta:true});driveStatus();
    out.textContent=[road,weather,length==='full'?'Full show selected.':length+' minute target selected.',
      b.full?.url?'Recorded traffic may be older.':b.textOnly?'Reading edition.':'Tap play to listen. For offline audio, make an MP3 and keep this screen open.'].join(' ');
    if(b.full?.url)await cacheAudio(true);
  }catch{out.textContent='Could not refresh this drive. Check Live before leaving.';}
  finally{btn.disabled=false;}
};
$('#offlineMP3').onclick=()=>renderLocal(false);
$('#renderedAudio').onplay=()=>audio.pause();
audio.addEventListener('play',()=>$('#renderedAudio').pause());
new MutationObserver(()=>{$('#renderText').textContent=$('#localStatus').textContent;}).observe($('#localStatus'),{childList:true,subtree:true});
let playingFile;
async function persistRecording(file,key,chapters,hidden,reused){
  const url='/local-episodes/'+key+(hidden?'-safe':'')+'.mp3';
  const db=await caches.open('pi-recordings');
  await db.put(url,new Response(file,{headers:{'Content-Type':'audio/mpeg'}}));
  const row={url,key,hidden,chapters,bytes:file.size,at:Date.now(),reused};
  store.set('recordings',[row,...store.get('recordings',[]).filter(x=>x.url!==url)]);
  if(!store.get('recordings',[]).some(x=>x.at===row.at))throw Error('Storage full');
  listRecordings();usagePanel();
}
function listRecordings(){
  const root=$('#recordings');root.replaceChildren();
  const rows=store.get('recordings',[]);
  if(!rows.length)root.textContent='Make a full MP3 from Today to save it on this device.';
  for(const f of rows){
    const name=f.key+(f.hidden?' · scores hidden':'');
    radioRow(root,name,(f.bytes/1e6).toFixed(1)+' MB · '+f.reused+' cached clips · Recorded traffic · Play or resume',async()=>{
      if(spoilersHidden()&&!f.hidden)return toast('This recording may include scores.');
      const hit=await caches.open('pi-recordings').then(c=>c.match(f.url)).catch(()=>null);
      if(!hit)return toast('This device cleared the file. Make the recording again.');
      const file=await hit.blob();
      savePlayback();audio.pause();if(playingFile)URL.revokeObjectURL(playingFile);
      playingFile=URL.createObjectURL(file);
      queue=f.chapters.map(c=>({...c,url:playingFile}));queueEdition=f.key;queueKind='briefing';fullMode=true;queueVariant='local.'+f.at;
      const p=playbackProgress(f.key,queueVariant);
      playAt(Math.max(0,queue.findIndex(x=>x.id===p?.id)),Math.max(0,(p?.time||0)-3));
    });
    const remove=document.createElement('button');remove.className='link-btn';remove.textContent='Remove download';
    remove.onclick=async()=>{if(!confirm('Remove '+name+' from this device?'))return;
      await caches.open('pi-recordings').then(c=>c.delete(f.url)).catch(()=>{});
      store.set('recordings',store.get('recordings',[]).filter(x=>x.url!==f.url));listRecordings();usagePanel();};
    root.append(remove);
  }
}
function renderChallenge(g,date){
  const root=$('#challenge'),c=g.challenge;root.hidden=!c;if(!c)return;
  const saved=store.get('challenge.'+date,{}),t=store.get('trivia.'+date,null);
  const score=(t?.score||0)+Number(store.get('riddleScore.'+date,false))+Number(saved.pick===c.answer)+Number(store.get('accuse.minute-'+date,null)===g.mystery?.culprit)+Number(!!g.word&&wordState(g.word).guesses.includes(g.word.answer));
  root.innerHTML='<h3>Daily challenge · '+score+' / '+(3+Number(!!g.riddle)+g.trivia.questions.length)+'</h3><p class="hint">Trivia, riddle, word, mystery and fact or fiction</p><h4>Fact or fiction?</h4><p>'+esc(c.claim)+'</p>';
  const choose=(label,field,value)=>{const el=document.createElement('button');el.className='btn btn-ghost';el.textContent=label;
    el.onclick=()=>{store.set('challenge.'+date,{...saved,[field]:value});renderGames();};root.append(el);};
  if(saved.pick==null){choose('Fact','pick',true);choose('Fiction','pick',false);}
  else root.append((saved.pick===c.answer?'Correct. ':'Try again next show. ')+c.why);
  root.insertAdjacentHTML('beforeend','<h4>Would you rather…</h4>');
  if(!saved.choice){choose(c.a,'choice',c.a);choose(c.b,'choice',c.b);}
  else root.append('You chose '+saved.choice+'. Theo · '+c.theo+' Maya · '+c.maya);
}
const tracks=()=>store.get('trackedStories',[]);
function matchesTrack(s,t){
  if(t.url&&s.sources?.some(x=>x.url===t.url))return true;
  const words=new Set(s.headline.toLowerCase().match(/[a-z]{5,}/g));
  return t.words.filter(w=>words.has(w)).length>=3;
}
function moreCoverage(s){
  const root=$('#deepDive'),follow=$('#trackStory');
  const tracked=()=>tracks().some(t=>t.id===s.id||matchesTrack(s,t));
  const update=()=>follow.textContent=tracked()?'Unfollow story':'Follow story';
  update();follow.onclick=()=>{
    store.set('trackedStories',tracked()?tracks().filter(t=>t.id!==s.id&&!matchesTrack(s,t)):[{id:s.id,url:s.sources?.[0]?.url,words:[...new Set(s.headline.toLowerCase().match(/[a-z]{5,}/g))]},...tracks()].slice(0,40));
    update();showFeatures();};
  for(const [label,line] of Object.entries(s.context||{}))radioRow(root,label,line);
  if(!s.update)for(const item of s.timeline||[])radioRow(root,'Related coverage · '+item.headline,item.gist);
  const related=visibleStories(briefing?.sourceHeadlines).filter(x=>/^https?:\/\//.test(x.link)&&matchesTrack(s,{words:x.title.toLowerCase().match(/[a-z]{5,}/g)||[]}));
  for(const x of related.slice(0,3))radioRow(root,x.title,x.outlet,()=>window.open(x.link,'_blank','noopener'));
  if(!root.children.length)root.textContent='Open the publisher links below for more reporting.';
}
function showFeatures(){
  const root=$('#specials');root.replaceChildren();
  const stories=visibleStories(briefing?.stories);
  const display=(title,s)=>radioRow(root,title+' · '+s.headline,s.gist,()=>openReader(s));
  for(const s of stories.filter(s=>tracks().some(t=>matchesTrack(s,t))))display('Following',s);
  const deep=stories.filter(s=>s.full||s.sources?.length>1).sort((a,b)=>(b.full?.length||0)-(a.full?.length||0))[0];
  if(deep)display('The Rabbit Hole',deep);
  else if(stories.length)display('Today’s lead story',stories[0]);
  const good=stories.find(s=>s.beat==='good'&&s.tone==='light');
  if(good)display('Good news break',good);
  for(const s of stories.filter(s=>s.cat==='houston'&&/weekend|festival|saturday|sunday|concert|exhibit/i.test(s.headline+' '+s.gist)).slice(0,3))display('Houston this weekend',s);
  const culture=stories.find(s=>s.cat==='culture'&&s.tone==='light');
  if(culture&&briefing.edition==='pm')display('Tonight’s entertainment',culture);
  if(!good)radioRow(root,'Good news break','Find uplifting coverage on the Good News Network',()=>window.open('https://www.goodnewsnetwork.org/','_blank','noopener'));
  radioRow(root,'Houston weekend calendar','Browse events and current times on Visit Houston',()=>window.open('https://www.visithoustontexas.com/events/','_blank','noopener'));
  const day=currentHoustonDate(),stamp=new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'});
  const event=store.get('historyEvent',{});
  const browse=()=>window.open('https://en.wikipedia.org/wiki/'+stamp.replace(' ','_'),'_blank','noopener');
  radioRow(root,'On this day · '+stamp,event.date===day?event.caption:'Explore history and culture from Wikipedia',async()=>{
    if(event.date===day)return browse();
    try{
      const res=await fetch('https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/'+day.slice(5).replace('-','/'),{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)});
      const events=(await res.json()).events.filter(x=>/music|film|album|museum|concert|book|television|theatre|novel|spacecraft|satellite|launches/i.test(x.text)&&!/attack|died|killed|bomb|war |shooting|assault|murder|death|military|crash|missile/i.test(x.text));
      const item=events[Number(day.slice(0,4))%events.length];
      if(!item)throw Error();
      store.set('historyEvent',{date:day,caption:item.year+' · '+item.text+' · Wikipedia'});showFeatures();
    }catch{radioRow(root,'Open the date on Wikipedia','Historical highlights unavailable here',browse);}
  });
}
$('#week').onclick=async e=>{
  const btn=e.currentTarget,root=$('#weekList');btn.disabled=true;root.textContent='Checking the last seven days…';
  const rows=[],seen=new Set(),day=currentHoustonDate();
  try{
    for(let i=0;i<7;i++){
      const date=new Date(Date.parse(day)-i*86400000).toISOString().slice(0,10);
      const pair=await Promise.all(['-pm',''].map(async suffix=>{
        const key=date+suffix,cache=store.get('recap.'+key,null);
        if(i&&cache)return cache;
        const b=await archive(key);
        const items=(b?.stories||[]).map(({id,headline,gist,cat,sources,update,importance,full,catLabel})=>({id,headline,gist,cat,sources,update,importance,catLabel,full:full?.slice(0,1200),episodeDate:key}));
        if(i&&items.length)store.set('recap.'+key,items);
        return items;
      }));
      for(const s of visibleStories(pair.flat())){
        if(seen.has(s.headline))continue;seen.add(s.headline);
        rows.push({...s,tracked:tracks().some(t=>matchesTrack(s,t))});
      }
    }
    root.replaceChildren();
    const selected=rows.filter(s=>s.tracked||s.update||s.importance>=9);
    for(const s of (selected.length?selected:rows).sort((a,b)=>Number(b.tracked)-Number(a.tracked)).slice(0,25))
      radioRow(root,(s.tracked?'Following · ':'')+s.headline,s.episodeDate+' · '+(s.gist||s.catLabel||''),()=>openReader(s));
    if(!rows.length)root.textContent='No recent shows available.';
    for(let i=7;i<15;i++)for(const suffix of ['','-pm'])localStorage.removeItem('pi.recap.'+new Date(Date.parse(day)-i*86400000).toISOString().slice(0,10)+suffix);
  }finally{btn.disabled=false;}
};
$('#windDown').onclick=()=>{
  const stories=visibleStories(briefing?.stories).filter(s=>s.tone==='light'&&s.cat!=='sports'&&s.audio?.url);
  const parts=[...(briefing?.spark?.parts||[]),...stories].filter(s=>s.audio?.url&&(!spoilersHidden()||!sportsSpoiler(s)));
  if(!parts.length)return toast('No light segments available in this show.');
  savePlayback();audio.pause();queue=parts.map(s=>({id:s.id,title:s.headline||'A quiet moment',kicker:'Wind down',url:s.audio.url}));
  queueKind='cut';queueEdition='';queueVariant='sleep';fullMode=false;$('#sleep').value='20';$('#sleep').dispatchEvent(new Event('change'));playAt(0);
};

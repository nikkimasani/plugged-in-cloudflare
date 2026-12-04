// Plugged In — Nikki's morning briefing + live wire.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(`pi.${k}`); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`pi.${k}`, JSON.stringify(v)); } catch {} },
};
const CAT_COLOR = { top: 'var(--c-top)', politics: 'var(--c-politics)', houston: 'var(--c-houston)', tech: 'var(--c-tech)', money: 'var(--c-money)', culture: 'var(--c-culture)', sports: 'var(--c-sports)' };
const CATS = [['all', 'All'], ['top', 'Top'], ['politics', 'Politics'], ['houston', 'Houston'], ['tech', 'Tech & AI'], ['money', 'Money'], ['culture', 'Culture'], ['sports', 'Sports']];
const VOICES = [['gemini-aoede', 'Aoede · warm'], ['gemini-puck', 'Puck · upbeat'], ['openai-nova', 'Nova · steady']];
const SPEEDS = [1, 1.15, 1.3, 1.5];
const COUNTS = [[10, '10 · ~20 min'], [14, '14 · ~30 min'], [18, '18 · ~40 min'], [22, '22 · ~50 min']];

let briefing = null;
let queue = [];          // [{id, title, kicker, url, storyId}]
let qIndex = 0;
let queueKind = null;    // 'briefing' | 'single'
let live = null;
let liveFilter = 'all';

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
const mins = (s) => Math.max(1, Math.round((s || 0) / 60));
const timeOf = (iso) => iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
function ago(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!isFinite(m)) return '';
  if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}
function highlightWord(text, term) {
  const safe = esc(text);
  if (!term) return safe;
  const re = new RegExp(`\\b(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*)`, 'i');
  return safe.replace(re, '<mark class="lw">$1</mark>');
}

/* ---------------- tabs ---------------- */
function showView(name) {
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${name}`));
  $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.view === name));
  store.set('view', name);
  window.scrollTo(0, 0);
  if (name === 'live') loadLive();
  if (name === 'words') renderWords();
}
$$('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));

/* ---------------- briefing ---------------- */
async function loadBriefing() {
  $('#stories').innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  let data = null;
  try {
    const r = await fetch('/api/briefing', { cache: 'no-store' });
    data = await r.json();
    if (data.briefing) store.set('lastBriefing', data.briefing);
  } catch {
    const cached = store.get('lastBriefing', null);
    if (cached) data = { briefing: cached, stale: true, offline: true };
  }
  briefing = data?.briefing || null;
  renderBriefing(data || {});
  if (data?.building) setTimeout(loadBriefing, 30000);
}

function heardSet() { return new Set(store.get(`heard.${briefing?.date}`, [])); }
function markHeard(id) {
  if (!briefing) return; const h = heardSet(); h.add(id); store.set(`heard.${briefing.date}`, [...h]);
  $$(`.rundown button[data-id="${id}"]`).forEach((b) => b.classList.add('is-heard'));
}

function renderBriefing(data) {
  const b = briefing;
  const now = new Date();
  $('#dateline').textContent = `${now.toLocaleDateString('en-US', { weekday: 'short' })} · ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · Houston`;
  if (!b) {
    $('#stories').innerHTML = '';
    $('#briefingEmpty').hidden = false;
    $('#heroStatus').innerHTML = data.building ? '<i class="live-dot"></i> Building your briefing…' : 'No briefing yet';
    $('#playDrive').disabled = true; $('#playDriveMeta').textContent = '—';
    $('#rundown').innerHTML = '';
    return;
  }
  $('#briefingEmpty').hidden = true;
  const stories = b.stories || [];
  const builtLabel = data.stale ? `From ${new Date(b.builtAt).toLocaleDateString('en-US', { weekday: 'long' })}` : `Ready ${timeOf(b.builtAt)}`;
  const late = stories.filter((s) => s.late).length;
  $('#heroStatus').innerHTML = `${data.building ? '<i class="live-dot"></i> Updating · ' : ''}${esc(builtLabel)}${late ? ` · +${late} since` : ''}${data.offline ? ' · offline copy' : ''}`;
  $('#playDrive').disabled = false;
  $('#playDriveMeta').textContent = `${mins(b.totalSeconds)} min · ${stories.length} stories`;
  const resume = store.get('progress', null);
  $('#playDriveLabel').textContent = resume && resume.date === b.date && resume.index > 0 ? 'Pick up where you left off' : 'Play today’s drive';

  const heard = heardSet();
  $('#rundown').innerHTML = stories.map((s, i) =>
    `<li><button type="button" data-id="${s.id}" class="${heard.has(s.id) ? 'is-heard' : ''}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="t">${esc(s.teaser || s.headline)}</span></button></li>`).join('');
  $$('#rundown button').forEach((btn) => btn.addEventListener('click', () => {
    const idx = queue.findIndex((q) => q.storyId === btn.dataset.id);
    startBriefing(idx >= 0 ? idx : 0, 0);
  }));

  $('#stories').innerHTML = stories.map((s, i) => storyHTML(s, i)).join('') + lightningHTML(b.lightning);
  $('[data-lightning-play]')?.addEventListener('click', () => { const idx = buildQueue().findIndex((q) => q.id === 'lightning'); if (idx >= 0) startBriefing(idx, 0); });
  bindStoryActions();
  collectWords(stories, b.date);
  maybeAutoOffline();
}

function lightningHTML(l) {
  if (!l?.items?.length) return '';
  return `<section class="lightning" aria-label="Lightning round">
    <div class="kicker"><span class="cat" style="--cat:var(--signal)">Lightning round</span><span>with Theo</span></div>
    <ul>${l.items.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.line)}</a><span>${esc(x.outlet)}</span></li>`).join('')}</ul>
    ${l.audio?.url ? '<button class="act" type="button" data-lightning-play><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>Listen</button>' : ''}
  </section>`;
}

function storyHTML(s, i) {
  const src = (s.sources || []).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener" class="${x.newsletter ? 'nl' : ''}">${esc(x.name)}</a>`).join(' · ');
  const w = s.word;
  return `<article class="story" id="s-${s.id}" style="--cat:${CAT_COLOR[s.cat] || 'var(--signal)'}">
    <div class="kicker"><span>${String(i + 1).padStart(2, '0')}</span><span class="cat">${esc(s.catLabel || s.cat)}</span><span>${mins(s.audio?.seconds)} min</span>${s.host ? `<span>${s.host === 'theo' ? 'Theo' : 'Maya'}</span>` : ''}${s.late ? '<span class="late">Just in</span>' : ''}</div>
    <h2 class="headline">${esc(s.headline)}</h2>
    <p class="gist">${highlightWord(s.gist, w?.term)}</p>
    ${w ? `<button class="word-chip" type="button" data-word><span>Level-up</span><b>${esc(w.term)}</b></button>` : ''}
    <div class="actions">
      ${s.audio?.url ? `<button class="act" data-play="${s.id}" type="button"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>Listen</button>` : ''}
      <button class="act" data-deeper type="button" aria-expanded="false">Go deeper</button>
      <button class="act" data-lost type="button" aria-expanded="false">Lost me</button>
    </div>
    <div class="simpler" hidden><b>In plain words</b>${esc(s.simpler || s.gist)}</div>
    <div class="deeper" hidden>
      ${String(s.full || '').split(/\n+/).filter(Boolean).map((p) => `<p>${highlightWord(p, w?.term)}</p>`).join('')}
      ${s.whyItMatters ? `<div class="why"><b>Why it matters</b>${esc(s.whyItMatters)}</div>` : ''}
      <div class="sources">Sources: ${src}</div>
    </div>
  </article>`;
}

function bindStoryActions() {
  $$('.story').forEach((el) => {
    const id = el.id.slice(2);
    const s = briefing.stories.find((x) => x.id === id);
    $('[data-deeper]', el)?.addEventListener('click', (e) => {
      const box = $('.deeper', el); box.hidden = !box.hidden;
      e.currentTarget.classList.toggle('is-on', !box.hidden); e.currentTarget.setAttribute('aria-expanded', String(!box.hidden));
    });
    $('[data-lost]', el)?.addEventListener('click', (e) => {
      const box = $('.simpler', el); box.hidden = !box.hidden;
      e.currentTarget.classList.toggle('is-on', !box.hidden); e.currentTarget.setAttribute('aria-expanded', String(!box.hidden));
    });
    $('[data-word]', el)?.addEventListener('click', (e) => {
      const chip = e.currentTarget;
      const def = $('.word-def', chip);
      if (def) { def.remove(); return; }
      chip.insertAdjacentHTML('beforeend', `<span class="word-def">${esc(s.word.definition)}</span>`);
    });
    $('[data-play]', el)?.addEventListener('click', () => {
      const idx = queue.findIndex((q) => q.storyId === id);
      if (queueKind === 'briefing' && qIndex === idx && !audio.paused) { audio.pause(); return; }
      startBriefing(idx, 0);
    });
  });
}

/* ---------------- audio player ---------------- */
// Briefings play as ONE continuous file with chapter markers (so iPhones keep
// going with the screen locked or in the car). Older briefings without the
// joined file fall back to one clip per story.
const audio = $('#audio');
let speed = store.get('speed', 1);
let fullMode = false;
let lastChapter = -1;

function buildQueue() {
  if (!briefing) return [];
  const b = briefing;
  const label = (id, i) => {
    if (id === 'intro') return { title: 'Good morning', kicker: 'Cold open · Maya' };
    if (id === 'lightning') return { title: 'Lightning round', kicker: 'Quick hits · Theo' };
    if (id === 'outro') return { title: 'Word game & sign-off', kicker: 'Outro · Maya' };
    const idx = b.stories.findIndex((s) => s.id === id);
    const s = b.stories[idx];
    const host = s?.host ? ` · ${s.host === 'theo' ? 'Theo' : 'Maya'}` : '';
    return { title: s?.headline || '', kicker: `${String(idx + 1).padStart(2, '0')} · ${s?.catLabel || ''}${host}`, storyId: id };
  };
  if (b.full?.url && b.full.chapters?.length) {
    return b.full.chapters.map((c, i) => ({ id: c.id, url: b.full.url, start: c.start, end: c.end, ...label(c.id, i) }));
  }
  const segs = [];
  if (b.intro?.audio?.url) segs.push({ id: 'intro', url: b.intro.audio.url, ...label('intro') });
  b.stories.forEach((s) => s.audio?.url && segs.push({ id: s.id, url: s.audio.url, ...label(s.id) }));
  if (b.outro?.audio?.url) segs.push({ id: 'outro', url: b.outro.audio.url, ...label('outro') });
  return segs;
}

function startBriefing(index = 0, offset = 0) {
  queueKind = 'briefing';
  queue = buildQueue();
  fullMode = Boolean(queue[0]?.start != null);
  if (!queue.length) { toast('No audio in this briefing yet'); return; }
  playAt(Math.max(0, Math.min(index, queue.length - 1)), offset);
}

function seekTo(t) {
  if (audio.readyState >= 1) { audio.currentTime = t; return; }
  audio.addEventListener('loadedmetadata', () => { audio.currentTime = t; }, { once: true });
}

function showSegment(i) {
  const seg = queue[i]; if (!seg) return;
  $('#player').hidden = false; document.body.classList.add('has-player');
  $('#playerKicker').textContent = queueKind === 'single' ? seg.kicker : `${seg.kicker} · ${i + 1}/${queue.length}`;
  $('#playerTitle').textContent = seg.title;
  updateMediaSession(seg);
  $$('.rundown button').forEach((btn) => btn.classList.toggle('is-playing', btn.dataset.id === seg.storyId));
  $$('.act[data-play]').forEach((btn) => btn.classList.toggle('playing', btn.dataset.play === seg.storyId));
  if (queueKind === 'briefing' && seg.storyId) $(`.rundown button[data-id="${seg.storyId}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
}

function playAt(i, offset = 0) {
  qIndex = i; lastChapter = i;
  const seg = queue[i]; if (!seg) return;
  const fileUrl = seg.url;
  if (!audio.src || audio.src !== fileUrl) { audio.src = fileUrl; }
  audio.playbackRate = speed;
  seekTo((fullMode && queueKind === 'briefing' ? seg.start : 0) + offset);
  audio.play().catch(() => {});
  showSegment(i);
}

function chapterAt(t) {
  for (let i = queue.length - 1; i >= 0; i--) if (t + 0.05 >= queue[i].start) return i;
  return 0;
}

function next() {
  if (qIndex < queue.length - 1) {
    if (queueKind === 'briefing' && queue[qIndex].storyId) markHeard(queue[qIndex].storyId);
    playAt(qIndex + 1);
  } else audio.pause();
}
// Steering-wheel "back": replays the current story, or goes to the previous one in its first 4 seconds.
function prev() {
  const into = fullMode && queueKind === 'briefing' ? audio.currentTime - queue[qIndex].start : audio.currentTime;
  if (into > 4 || qIndex === 0) playAt(qIndex);
  else playAt(qIndex - 1);
}

audio.addEventListener('ended', () => {
  const seg = queue[qIndex];
  if (queueKind === 'briefing' && seg?.storyId) markHeard(seg.storyId);
  if (queueKind === 'briefing' && !fullMode && qIndex < queue.length - 1) { playAt(qIndex + 1); return; }
  $('#player').classList.remove('is-playing');
  if (queueKind === 'briefing') store.set('progress', null);
});
audio.addEventListener('play', () => { $('#player').classList.add('is-playing'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; });
audio.addEventListener('pause', () => { $('#player').classList.remove('is-playing'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; });
audio.addEventListener('error', () => { if (audio.src) toast('Audio didn’t load. Check your connection.'); if (queueKind === 'briefing' && !fullMode) setTimeout(next, 800); });
audio.addEventListener('timeupdate', () => {
  const t = audio.currentTime;
  let segStart = 0, segEnd = audio.duration || 0;
  if (fullMode && queueKind === 'briefing') {
    const ci = chapterAt(t);
    if (ci !== lastChapter) {
      if (queue[lastChapter]?.storyId && ci > lastChapter) markHeard(queue[lastChapter].storyId);
      lastChapter = ci; qIndex = ci; showSegment(ci);
    }
    segStart = queue[ci].start; segEnd = queue[ci].end;
  }
  const d = segEnd - segStart;
  $('#playerBar').style.width = d > 0 ? `${Math.min(100, ((t - segStart) / d) * 100)}%` : '0';
  if (queueKind === 'briefing' && briefing && Math.round(t) % 5 === 0) {
    store.set('progress', { date: briefing.date, index: qIndex, time: t - (fullMode ? queue[qIndex].start : 0) });
  }
  if ('mediaSession' in navigator && audio.duration && navigator.mediaSession.setPositionState) {
    try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate, position: Math.min(t, audio.duration) }); } catch {}
  }
});

function updateMediaSession(seg) {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: seg.title,
    artist: queueKind === 'single' ? 'Plugged In · Live wire' : `Plugged In · ${seg.kicker}`,
    album: briefing?.when || 'Plugged In',
    artwork: [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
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
  set('seekto', (e) => { if (e.seekTime != null) audio.currentTime = e.seekTime; });
}

$('#pcPlay').addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
$('#pcNext').addEventListener('click', next);
$('#pcPrev').addEventListener('click', prev);
function applySpeed() { audio.playbackRate = speed; $('#pcSpeed').textContent = `${speed}×`; renderSettings(); }
$('#pcSpeed').addEventListener('click', () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; store.set('speed', speed); applySpeed(); });

$('#playDrive').addEventListener('click', () => {
  const p = store.get('progress', null);
  if (p && briefing && p.date === briefing.date && p.index > 0) startBriefing(p.index, Math.max(0, p.time - 3));
  else startBriefing(0, 0);
});

/* ---------------- offline audio ---------------- */
async function cacheAudio(manual = false) {
  if (!briefing || !('caches' in window)) return;
  const urls = [...new Set(buildQueue().map((s) => s.url))];
  const el = $('#offlineState');
  try {
    const cache = await caches.open('pi-audio-v1');
    let done = 0;
    for (const url of urls) {
      if (!(await cache.match(url))) {
        let res = await fetch(url, { mode: 'cors' }).catch(() => null);
        if (!res || !res.ok) res = await fetch(url, { mode: 'no-cors' }).catch(() => null);
        if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
      }
      done++; el.textContent = `Saving audio for the drive · ${done}/${urls.length}`;
    }
    el.textContent = '✓ Saved for offline';
    // Tidy old days.
    for (const req of await cache.keys()) if (!urls.includes(req.url) && !req.url.includes('/speak/')) cache.delete(req);
    if (manual) toast('Today’s audio is saved on this phone');
  } catch { el.textContent = ''; if (manual) toast('Couldn’t save audio right now'); }
}
function maybeAutoOffline() {
  if (!store.get('autoOffline', true)) { $('#offlineState').textContent = ''; return; }
  const conn = navigator.connection;
  if (conn && (conn.saveData || /cellular/.test(conn.type || ''))) { $('#offlineState').textContent = 'On cellular · audio streams'; return; }
  cacheAudio(false);
}

/* ---------------- skim mode ---------------- */
let skimI = 0;
function openSkim(i = 0) {
  if (!briefing?.stories?.length) return;
  skimI = i; $('#skim').hidden = false; document.body.style.overflow = 'hidden'; renderSkim();
}
function closeSkim() { $('#skim').hidden = true; document.body.style.overflow = ''; }
function renderSkim() {
  const st = briefing.stories; const s = st[skimI];
  $('#skimBars').innerHTML = st.map((_, i) => `<i class="${i < skimI ? 'done' : i === skimI ? 'on' : ''}"></i>`).join('');
  $('#skimCard').style.setProperty('--cat', CAT_COLOR[s.cat] || 'var(--signal)');
  $('#skimCard').innerHTML = `<div class="num">${String(skimI + 1).padStart(2, '0')}</div>
    <div class="kicker"><span class="cat">${esc(s.catLabel)}</span><span>${mins(s.audio?.seconds)} min</span></div>
    <h2>${esc(s.headline)}</h2><p>${highlightWord(s.gist, s.word?.term)}</p>
    ${s.word ? `<div class="word-chip"><span>Level-up</span><b>${esc(s.word.term)}</b><span class="word-def" style="text-transform:none;letter-spacing:0;font:400 14px/1.4 var(--sans)">${esc(s.word.definition)}</span></div>` : ''}
    <div class="skim-actions">${s.audio?.url ? `<button class="act" data-skim-play type="button">Listen</button>` : ''}<button class="act" data-skim-more type="button">Read more</button></div>`;
  $('[data-skim-play]')?.addEventListener('click', () => { const idx = queue.findIndex((q) => q.storyId === s.id); startBriefing(idx, 0); });
  $('[data-skim-more]')?.addEventListener('click', () => {
    closeSkim(); const el = $(`#s-${s.id}`); el.scrollIntoView({ behavior: 'smooth' });
    const box = $('.deeper', el); if (box.hidden) $('[data-deeper]', el).click();
  });
}
$('#skimBtn').addEventListener('click', () => openSkim(0));
$('#skimClose').addEventListener('click', closeSkim);
$('#skimRight').addEventListener('click', () => { if (skimI < briefing.stories.length - 1) { skimI++; renderSkim(); } else closeSkim(); });
$('#skimLeft').addEventListener('click', () => { if (skimI > 0) { skimI--; renderSkim(); } });
let touchX = null;
$('#skim').addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
$('#skim').addEventListener('touchend', (e) => {
  if (touchX == null) return; const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) > 50) (dx < 0 ? $('#skimRight') : $('#skimLeft')).click();
});
document.addEventListener('keydown', (e) => {
  if ($('#skim').hidden) return;
  if (e.key === 'Escape') closeSkim(); if (e.key === 'ArrowRight') $('#skimRight').click(); if (e.key === 'ArrowLeft') $('#skimLeft').click();
});

/* ---------------- live wire ---------------- */
async function loadLive(refresh = false) {
  const list = $('#liveList');
  if (!live) list.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  $('#liveRefresh').classList.add('busy');
  try {
    const r = await fetch(`/api/live${refresh ? '?refresh=1' : ''}`, { cache: 'no-store' });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error);
    live = d; store.set('liveCache', d);
  } catch {
    live = live || store.get('liveCache', null);
    if (!live) { list.innerHTML = '<p class="hint">The live wire is unavailable right now.</p>'; }
  } finally { $('#liveRefresh').classList.remove('busy'); }
  if (live) renderLive();
}
function renderLive() {
  const lastSeen = store.get('liveSeen', 0);
  const items = (live.items || []).filter((it) => liveFilter === 'all' || it.cat === liveFilter);
  const fresh = (live.items || []).filter((it) => Date.parse(it.published) > lastSeen).length;
  $('#liveSince').innerHTML = lastSeen ? `Since you last checked · <b>${fresh} new</b> · updated ${esc(ago(live.builtAt))}` : `Updated ${esc(ago(live.builtAt))}`;
  $('#liveChips').innerHTML = CATS.map(([id, label]) => `<button class="chip ${liveFilter === id ? 'is-on' : ''}" data-cat="${id}" type="button">${label}</button>`).join('');
  $$('#liveChips .chip').forEach((c) => c.addEventListener('click', () => { liveFilter = c.dataset.cat; renderLive(); }));
  $('#liveList').innerHTML = items.map((it, i) => `<li class="live-item">
      <div class="meta">${Date.parse(it.published) > lastSeen && lastSeen ? '<span class="new">● New</span>' : ''}<span>${esc(timeOf(it.published))}</span><span>${esc(it.outlet)}</span></div>
      <h3>${esc(it.title)}</h3>
      ${it.gist ? `<p>${esc(it.gist)}</p>` : ''}
      <div class="side">
        <button class="round" data-speak="${i}" type="button" aria-label="Listen"><svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>
        <a class="round" href="${esc(it.link)}" target="_blank" rel="noopener" aria-label="Open source"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg></a>
      </div></li>`).join('') || '<p class="hint">Nothing new in this section.</p>';
  $$('[data-speak]').forEach((btn) => btn.addEventListener('click', () => speakItem(items[+btn.dataset.speak], btn)));
  // Mark as seen once she has looked at it.
  clearTimeout(renderLive._seen);
  renderLive._seen = setTimeout(() => { store.set('liveSeen', Date.now()); $('#liveDot').hidden = true; }, 4000);
}
async function speakItem(it, btn) {
  btn.classList.add('busy');
  try {
    const r = await fetch('/api/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `${it.title}. ${it.gist || ''}`, voice: store.get('voice', 'gemini-aoede') }) });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error);
    queueKind = 'single';
    queue = [{ id: it.id, title: it.title, kicker: `Live · ${it.outlet}`, url: d.url }];
    playAt(0);
    $$('.round.playing').forEach((b) => b.classList.remove('playing')); btn.classList.add('playing');
  } catch { toast('Couldn’t read that one aloud'); }
  finally { btn.classList.remove('busy'); }
}
$('#liveRefresh').addEventListener('click', () => loadLive(true));
async function checkLiveDot() {
  try {
    const r = await fetch('/api/live', { cache: 'no-store' }); const d = await r.json();
    if (d.ok) { live = d; const seen = store.get('liveSeen', 0); $('#liveDot').hidden = !(seen && d.items.some((it) => Date.parse(it.published) > seen)); }
  } catch {}
}

/* ---------------- words ---------------- */
function collectWords(stories, date) {
  const words = store.get('words', []);
  const have = new Set(words.map((w) => w.term.toLowerCase()));
  for (const s of stories) {
    if (s.word?.term && !have.has(s.word.term.toLowerCase())) {
      words.unshift({ ...s.word, headline: s.headline, date }); have.add(s.word.term.toLowerCase());
    }
  }
  store.set('words', words.slice(0, 400));
}
function renderWords() {
  const words = store.get('words', []);
  $('#wordsCount').textContent = `${words.length} word${words.length === 1 ? '' : 's'} collected`;
  $('#quizBtn').disabled = words.length < 4;
  $('#wordList').innerHTML = words.map((w) => `<li class="word-item"><div class="term">${esc(w.term)}</div><p class="def">${esc(w.definition)}</p>${w.inContext ? `<p class="ctx">“${highlightWord(w.inContext, w.term)}”</p>` : ''}<div class="from">${esc(w.date)} · ${esc(w.headline)}</div></li>`).join('') || '<p class="hint">Words from each briefing land here.</p>';
}
let quizScore = 0, quizN = 0;
function quizQuestion() {
  const words = store.get('words', []);
  if (words.length < 4) return;
  const pool = [...words].sort(() => Math.random() - 0.5);
  const answer = pool[0]; const opts = pool.slice(0, 4).sort(() => Math.random() - 0.5);
  const q = $('#quiz'); q.hidden = false;
  q.innerHTML = `<div class="q">Which word means…</div><div class="prompt">${esc(answer.definition)}</div>
    <div class="opts">${opts.map((o) => `<button class="opt" type="button" data-t="${esc(o.term)}">${esc(o.term)}</button>`).join('')}</div>
    <div class="qfoot"><span>${quizScore}/${quizN} right</span><button class="btn btn-small btn-ghost" id="quizDone" type="button">Done</button></div>`;
  $$('.opt', q).forEach((b) => b.addEventListener('click', () => {
    quizN++; const right = b.dataset.t === answer.term; if (right) quizScore++;
    $$('.opt', q).forEach((x) => { x.disabled = true; if (x.dataset.t === answer.term) x.classList.add('right'); });
    if (!right) b.classList.add('wrong');
    setTimeout(quizQuestion, right ? 900 : 1800);
  }));
  $('#quizDone').addEventListener('click', () => { q.hidden = true; });
}
$('#quizBtn').addEventListener('click', () => { quizScore = 0; quizN = 0; quizQuestion(); });

/* ---------------- settings ---------------- */
function renderSettings() {
  const v = store.get('voice', 'gemini-aoede');
  $('#voiceSeg').innerHTML = VOICES.map(([id, l]) => `<button type="button" class="${v === id ? 'is-on' : ''}" data-v="${id}">${l}</button>`).join('');
  $$('#voiceSeg button').forEach((b) => b.addEventListener('click', () => { store.set('voice', b.dataset.v); renderSettings(); savePrefs({ voice: b.dataset.v }); }));
  const c = store.get('count', 14);
  $('#countSeg').innerHTML = COUNTS.map(([n, l]) => `<button type="button" class="${c === n ? 'is-on' : ''}" data-c="${n}">${l}</button>`).join('');
  $$('#countSeg button').forEach((b) => b.addEventListener('click', () => { store.set('count', +b.dataset.c); renderSettings(); savePrefs({ count: +b.dataset.c }); }));
  $('#speedSeg').innerHTML = SPEEDS.map((s) => `<button type="button" class="${speed === s ? 'is-on' : ''}" data-s="${s}">${s}×</button>`).join('');
  $$('#speedSeg button').forEach((b) => b.addEventListener('click', () => { speed = +b.dataset.s; store.set('speed', speed); applySpeed(); }));
  $('#autoOffline').checked = store.get('autoOffline', true);
}
async function savePrefs(patch) {
  try {
    const r = await fetch('/api/prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
    const d = await r.json(); if (!d.ok) throw new Error();
    toast('Saved. Applies to the next briefing.');
  } catch { toast('Couldn’t save that setting. Try again.'); }
}
async function loadPrefs() {
  try { const d = await (await fetch('/api/prefs', { cache: 'no-store' })).json(); if (d.ok) { store.set('count', d.prefs.count); store.set('voice', d.prefs.voice); renderSettings(); } } catch {}
}
$('#autoOffline').addEventListener('change', (e) => store.set('autoOffline', e.target.checked));
$('#downloadNow').addEventListener('click', () => cacheAudio(true));
async function buildNow(btn) {
  btn.disabled = true; $('#buildMsg').textContent = 'Building… this takes about two minutes. You can leave the app open.';
  $('#heroStatus').innerHTML = '<i class="live-dot"></i> Building your briefing…';
  try {
    const r = await fetch('/api/build', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'full', voice: store.get('voice', 'gemini-aoede'), count: store.get('count', 14) }) });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error);
    $('#buildMsg').textContent = `Done: ${d.stories} stories, ${mins(d.totalSeconds)} minutes.`;
    toast('Your briefing is ready'); store.set('progress', null);
    await loadBriefing(); showView('briefing');
  } catch (e) { $('#buildMsg').textContent = e.message || 'Build failed.'; toast(e.message || 'Build failed'); loadBriefing(); }
  finally { btn.disabled = false; }
}
$('#buildNow').addEventListener('click', (e) => buildNow(e.currentTarget));
$('#buildNowEmpty').addEventListener('click', (e) => buildNow(e.currentTarget));

/* ---------------- boot ---------------- */
applySpeed();
renderSettings();
loadPrefs();
const startView = new URLSearchParams(location.search).get('view');
showView(startView || (store.get('view', 'briefing') === 'settings' ? 'briefing' : store.get('view', 'briefing')));
loadBriefing();
setTimeout(checkLiveDot, 2500);
setInterval(() => { if (document.visibilityState === 'visible') checkLiveDot(); }, 10 * 60e3);
document.addEventListener('visibilitychange', () => {
  // Opening the app after 3 AM picks up the new day's briefing.
  if (document.visibilityState === 'visible' && briefing && briefing.date !== new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date())) loadBriefing();
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

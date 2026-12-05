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
const VOICES = [['gemini-aoede', 'Warm voices (with credit)'], ['openai-nova', 'Standard voices']];
const SPEEDS = [1, 1.15, 1.3, 1.5];
const COUNTS = [[10, '10 stories, about 20 min'], [14, '14 stories, about 30 min'], [18, '18 stories, about 40 min'], [22, '22 stories, about 50 min']];
const HOST = { maya: 'Maya', theo: 'Theo' };

let briefing = null;
let queue = [];
let qIndex = 0;
let queueKind = null;
let live = null;
let liveFilter = 'all';

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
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
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${name}`));
  $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.view === name));
  if (name !== 'settings') store.set('view', name);
  window.scrollTo(0, 0);
  if (name === 'live') loadLive();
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
  else { list.unshift({ ...story, savedAt: Date.now() }); toast('Saved for later'); }
  store.set('saved', list.slice(0, 200));
  $$(`[data-save="${story.id}"]`).forEach((b) => b.classList.toggle('on', isSaved(story.id)));
  if ($('#view-saved').classList.contains('is-active')) renderSaved();
  return isSaved(story.id);
}

/* ---------------- today ---------------- */
async function loadBriefing() {
  $('#featured').innerHTML = '<div class="feat skeleton"></div>';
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
  renderToday(data || {});
  if (data?.building) setTimeout(loadBriefing, 30000);
}

function heardSet() { return new Set(store.get(`heard.${briefing?.date}`, [])); }
function markHeard(id) {
  if (!briefing) return; const h = heardSet(); h.add(id); store.set(`heard.${briefing.date}`, [...h]);
  updateDriveProgress(); renderBubbles();
}
const readSet = () => new Set(store.get(`read.${briefing?.date}`, []));
function markRead(id) { if (!briefing) return; const r = readSet(); r.add(id); store.set(`read.${briefing.date}`, [...r]); renderBubbles(); }

function renderToday(data) {
  const now = new Date();
  $('#dateline').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const b = briefing;
  if (!b) {
    ['#featured', '#featuredDots', '#bubbles', '#stories', '#lightningWrap'].forEach((s) => { $(s).innerHTML = ''; });
    $('#briefingEmpty').hidden = false; $('#drive').hidden = true; $('#moreHead').hidden = true;
    if (data.building) $('#briefingEmpty p').textContent = 'Building today’s show now. This page will update when it’s ready.';
    return;
  }
  $('#briefingEmpty').hidden = true; $('#drive').hidden = false;
  const stories = b.stories || [];
  renderBubbles();

  // Featured carousel: the first three stories.
  const feats = stories.slice(0, 3);
  $('#featured').innerHTML = feats.map((s) => `
    <article class="feat" data-story="${s.id}" style="--cat:${CAT_COLOR[s.cat] || 'var(--accent)'}" tabindex="0" aria-label="${esc(s.headline)}">
      <div class="feat-img" style="background-image:${cssUrl(s.image)}"></div>
      <div class="feat-body">
        <span class="pill">${esc(s.catLabel || CAT_LABEL[s.cat] || '')}</span>
        <h2>${esc(s.headline)}</h2>
        <p>${esc(s.gist)}</p>
        <div class="feat-meta"><span>${esc(s.sources?.[0]?.name || '')}, ${mins(s.audio?.seconds)} min</span>
          ${b.full?.url || s.audio?.url ? `<button class="feat-listen" type="button" data-listen="${s.id}">${playSvg}Listen</button>` : ''}</div>
      </div>
    </article>`).join('');
  $('#featuredDots').innerHTML = feats.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('');
  const fe = $('#featured');
  fe.onscroll = () => {
    const i = Math.round(fe.scrollLeft / (fe.firstElementChild?.offsetWidth + 12 || 1));
    $$('#featuredDots i').forEach((d, j) => d.classList.toggle('on', i === j));
  };

  // Drive card.
  const total = b.full?.seconds || b.totalSeconds;
  const resume = store.get('progress', null);
  $('#playDrive').disabled = false;
  $('#playDriveLabel').textContent = resume && resume.date === b.date && resume.index > 0 ? 'Pick up where you left off' : 'Your drive';
  $('#playDriveMeta').textContent = `${mins(total)} min with Maya and Theo, ${stories.length} stories${data.stale ? `, from ${new Date(b.builtAt).toLocaleDateString('en-US', { weekday: 'long' })}` : ''}${data.offline ? ', offline copy' : ''}`;
  updateDriveProgress();

  // More for you.
  const rest = stories.slice(3);
  $('#moreHead').hidden = !rest.length;
  $('#stories').innerHTML = rest.map((s) => rowHTML(s)).join('');
  $('#lightningWrap').innerHTML = lightningHTML(b.lightning);
  $('[data-lightning-play]')?.addEventListener('click', () => { const idx = buildQueue().findIndex((q) => q.id === 'lightning'); if (idx >= 0) startBriefing(idx, 0); });

  bindStoryHandles(document.getElementById('view-today'));
  collectWords(stories, b.date);
  maybeAutoOffline();
}

function renderBubbles() {
  if (!briefing) return;
  const read = readSet(); const heard = heardSet();
  const cats = [];
  for (const s of briefing.stories) if (!cats.includes(s.cat)) cats.push(s.cat);
  $('#bubbles').innerHTML = cats.map((c) => {
    const list = briefing.stories.filter((s) => s.cat === c);
    const img = list.find((s) => s.image)?.image;
    const unread = list.some((s) => !read.has(s.id) && !heard.has(s.id));
    return `<button class="bubble ${unread ? 'unread' : ''}" type="button" role="listitem" data-bubble="${c}" style="--cat:${CAT_COLOR[c] || 'var(--accent)'}">
      <span class="bubble-ring"><span class="bubble-img" style="display:block;background-image:${cssUrl(img)}"></span></span><span>${esc(CAT_LABEL[c] || c)}</span></button>`;
  }).join('');
  $$('[data-bubble]').forEach((el) => el.addEventListener('click', () => openSkim(briefing.stories.filter((s) => s.cat === el.dataset.bubble))));
}

function rowHTML(s, { removable = false } = {}) {
  return `<article class="row ${s.image ? '' : 'noimg'}" data-story="${s.id}" style="--cat:${CAT_COLOR[s.cat] || 'var(--accent)'}" tabindex="0">
    <div>
      <span class="row-cat">${esc(s.catLabel || CAT_LABEL[s.cat] || '')}</span>
      <h3>${esc(s.headline)}</h3>
      <p>${esc(s.gist)}</p>
      <div class="row-meta"><span>${esc(s.sources?.[0]?.name || '')}</span><span>${mins(s.audio?.seconds)} min</span>${s.host ? `<span>${HOST[s.host] || ''}</span>` : ''}${s.late ? '<span class="new">Just in</span>' : ''}
        <span class="row-actions">
          ${s.audio?.url || briefing?.full?.url ? `<button class="mini" type="button" data-listen="${s.id}" aria-label="Listen">${playSvg}</button>` : ''}
          <button class="mini ${isSaved(s.id) ? 'on' : ''}" type="button" data-save="${s.id}" aria-label="${removable ? 'Remove from Saved' : 'Save for later'}">${bookmarkSvg}</button>
        </span></div>
    </div>
    ${s.image ? `<div class="row-thumb" style="background-image:${cssUrl(s.image)}"></div>` : ''}
  </article>`;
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
  $$('[data-save]', root).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const s = findStory(b.dataset.save); if (s) toggleSave(s); }));
}

function listenTo(id) {
  const q = buildQueue();
  const idx = q.findIndex((x) => x.storyId === id);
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
  if (!s) return;
  readerStory = s;
  markRead(s.id);
  const w = s.word;
  const src = (s.sources || []).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`).join(', ');
  $('#readerBody').innerHTML = `
    ${s.image ? `<div class="r-hero" style="--cat:${CAT_COLOR[s.cat]};background-image:${cssUrl(s.image)}" role="img" aria-label=""></div>` : ''}
    <div class="r-cat" style="--cat:${CAT_COLOR[s.cat] || 'var(--accent)'}"><span class="pill">${esc(s.catLabel || CAT_LABEL[s.cat] || '')}</span></div>
    <h1 class="r-title" id="readerTitle">${esc(s.headline)}</h1>
    <div class="r-meta"><span>${esc(s.sources?.[0]?.name || '')}</span><span>${mins(((s.full || '').split(/\s+/).length / 230) * 60)} min read</span>${s.host ? `<span>Read on air by ${HOST[s.host]}</span>` : ''}</div>
    <p class="r-lead">${highlightWord(s.gist, w?.term)}</p>
    <button class="btn btn-ghost r-lost" type="button" id="lostBtn" aria-expanded="false">Lost me? Say it simpler</button>
    <div class="r-simple" id="rSimple" hidden>${esc(s.simpler || s.gist)}</div>
    ${s.summary?.length ? `<section class="r-sum" aria-labelledby="sumTitle"><h2 id="sumTitle">The rundown</h2><ul>${s.summary.map((x) => `<li>${highlightWord(x, w?.term)}</li>`).join('')}</ul></section>` : ''}
    <div class="r-text">${String(s.full || '').split(/\n+/).filter(Boolean).map((p) => `<p>${highlightWord(p, w?.term)}</p>`).join('')}</div>
    ${s.whyItMatters ? `<div class="r-why"><b>Why it matters</b>${esc(s.whyItMatters)}</div>` : ''}
    ${w ? `<div class="r-word"><b>Level-up word</b><div class="t">${esc(w.term)}</div><p>${esc(w.definition)}</p></div>` : ''}
    <p class="r-sources">Sources: ${src}</p>`;
  $('#lostBtn').addEventListener('click', (e) => { const box = $('#rSimple'); box.hidden = !box.hidden; e.currentTarget.setAttribute('aria-expanded', String(!box.hidden)); });
  $('#readerSave').classList.toggle('on', isSaved(s.id));
  $('#aaPanel').hidden = true; $('#readerAa').setAttribute('aria-expanded', 'false');
  applyReaderPrefs();
  $('#reader').hidden = false; $('#reader').scrollTop = 0; document.body.classList.add('lock');
  history.pushState({ reader: s.id }, '', `#story-${s.id}`);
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
    <h2>${esc(s.headline)}</h2><p>${highlightWord(s.gist, s.word?.term)}</p>
    <div class="skim-actions"><button class="primary" type="button" data-skim-more>Read the story</button>${s.audio?.url || briefing?.full?.url ? '<button type="button" data-skim-play>Listen</button>' : ''}</div>`;
  $('[data-skim-play]')?.addEventListener('click', () => listenTo(s.id));
  $('[data-skim-more]')?.addEventListener('click', () => { closeSkim(); openReader(s); });
}
$('#skimAll').addEventListener('click', () => openSkim(briefing?.stories || []));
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
const audio = $('#audio');
let speed = store.get('speed', 1);
let fullMode = false;
let lastChapter = -1;

function buildQueue() {
  if (!briefing) return [];
  const b = briefing;
  const label = (id) => {
    if (id === 'intro') return { title: 'Good morning', kicker: 'Cold open with Maya' };
    if (id === 'lightning') return { title: 'Lightning round', kicker: 'Quick hits with Theo' };
    if (id === 'outro') return { title: 'Word game and sign-off', kicker: 'Closing with Maya' };
    const idx = b.stories.findIndex((s) => s.id === id);
    const s = b.stories[idx];
    return { title: s?.headline || '', kicker: `${s?.catLabel || ''}${s?.host ? ` with ${HOST[s.host]}` : ''}`, storyId: id };
  };
  if (b.full?.url && b.full.chapters?.length) {
    return b.full.chapters.map((c) => ({ id: c.id, url: b.full.url, start: c.start, end: c.end, ...label(c.id) }));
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
  $('#playerKicker').textContent = queueKind === 'single' ? seg.kicker : `${seg.kicker}, ${i + 1} of ${queue.length}`;
  $('#playerTitle').textContent = seg.title;
  updateMediaSession(seg);
  $$('[data-listen]').forEach((btn) => btn.classList.toggle('playing', btn.dataset.listen === seg.storyId));
}

function playAt(i, offset = 0) {
  qIndex = i; lastChapter = i;
  const seg = queue[i]; if (!seg) return;
  if (!audio.src || audio.src !== seg.url) audio.src = seg.url;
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
  if (into > 4 || qIndex === 0) playAt(qIndex); else playAt(qIndex - 1);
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
    store.set('progress', { date: briefing.date, index: qIndex, time: t - (fullMode ? queue[qIndex].start : 0), abs: t });
    updateDriveProgress();
  }
  if ('mediaSession' in navigator && audio.duration && navigator.mediaSession.setPositionState) {
    try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate, position: Math.min(t, audio.duration) }); } catch {}
  }
});
function updateDriveProgress() {
  const p = store.get('progress', null);
  const total = briefing?.full?.seconds;
  $('#driveFill').style.width = p && briefing && p.date === briefing.date && total ? `${Math.min(100, ((p.abs || 0) / total) * 100)}%` : '0';
}

function updateMediaSession(seg) {
  if (!('mediaSession' in navigator)) return;
  const s = seg.storyId ? findStory(seg.storyId) : null;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: seg.title,
    artist: queueKind === 'single' ? 'Plugged In' : `Plugged In, ${seg.kicker}`,
    album: briefing?.when || 'Plugged In',
    artwork: [...(s?.image ? [{ src: s.image, sizes: '512x512' }] : []), { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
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
  if (queueKind === 'briefing' && !audio.paused) { audio.pause(); return; }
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
        el.textContent = 'Saving today’s show to this phone…';
        let res = await fetch(url, { mode: 'cors' }).catch(() => null);
        if (!res || !res.ok) res = await fetch(url, { mode: 'no-cors' }).catch(() => null);
        if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
      }
      done++;
    }
    el.textContent = 'Saved on this phone for the drive';
    for (const req of await cache.keys()) if (!urls.includes(req.url) && !req.url.includes('/speak/')) cache.delete(req);
    if (manual) toast('Today’s show is saved on this phone');
  } catch { el.textContent = ''; if (manual) toast('Couldn’t save the show right now'); }
}
function maybeAutoOffline() {
  if (!store.get('autoOffline', true)) { $('#offlineState').textContent = ''; return; }
  const conn = navigator.connection;
  if (conn && (conn.saveData || /cellular/.test(conn.type || ''))) { $('#offlineState').textContent = 'On cellular, so the show streams'; return; }
  cacheAudio(false);
}

/* ---------------- live ---------------- */
async function loadLive(refresh = false) {
  const list = $('#liveList');
  if (!live) list.innerHTML = '<div class="skeleton" style="height:110px;margin-top:8px"></div><div class="skeleton" style="height:110px;margin-top:12px"></div>';
  $('#liveRefresh').classList.add('busy');
  try {
    const r = await fetch(`/api/live${refresh ? '?refresh=1' : ''}`, { cache: 'no-store' });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error);
    live = d; store.set('liveCache', d);
  } catch {
    live = live || store.get('liveCache', null);
    if (!live) list.innerHTML = '<p class="hint">The live feed can’t load right now. Pull to refresh when you have signal.</p>';
  } finally { $('#liveRefresh').classList.remove('busy'); }
  if (live) renderLive();
}
function renderLive() {
  const lastSeen = store.get('liveSeen', 0);
  const items = (live.items || []).filter((it) => liveFilter === 'all' || it.cat === liveFilter);
  const fresh = (live.items || []).filter((it) => Date.parse(it.published) > lastSeen).length;
  $('#liveSince').textContent = lastSeen ? `${fresh} new since you last looked` : `Updated ${ago(live.builtAt)}`;
  $('#liveChips').innerHTML = CATS.map(([id, label]) => `<button class="chip ${liveFilter === id ? 'is-on' : ''}" data-cat="${id}" type="button">${label}</button>`).join('');
  $$('#liveChips .chip').forEach((c) => c.addEventListener('click', () => { liveFilter = c.dataset.cat; renderLive(); }));
  $('#liveList').innerHTML = items.map((it, i) => `<article class="row ${it.image ? '' : 'noimg'}" style="--cat:${CAT_COLOR[it.cat] || 'var(--accent)'}" data-href="${esc(it.link)}" tabindex="0">
      <div>
        <span class="row-cat">${esc(CAT_LABEL[it.cat] || '')}</span>
        <h3>${esc(it.title)}</h3>
        ${it.gist ? `<p>${esc(it.gist)}</p>` : ''}
        <div class="row-meta">${lastSeen && Date.parse(it.published) > lastSeen ? '<span class="new">New</span>' : ''}<span>${esc(it.outlet)}</span><span>${esc(timeOf(it.published))}</span>
          <span class="row-actions"><button class="mini" data-speak="${i}" type="button" aria-label="Listen">${playSvg}</button></span></div>
      </div>
      ${it.image ? `<div class="row-thumb" style="background-image:${cssUrl(it.image)}"></div>` : ''}
    </article>`).join('') || '<p class="hint">Nothing new in this section yet.</p>';
  $$('#liveList [data-href]').forEach((el) => el.addEventListener('click', (e) => { if (!e.target.closest('button')) window.open(el.dataset.href, '_blank', 'noopener'); }));
  $$('[data-speak]').forEach((btn) => btn.addEventListener('click', (e) => { e.stopPropagation(); speakItem(items[+btn.dataset.speak], btn); }));
  clearTimeout(renderLive._seen);
  renderLive._seen = setTimeout(() => { store.set('liveSeen', Date.now()); $('#liveDot').hidden = true; }, 4000);
}
async function speakItem(it, btn) {
  btn.classList.add('busy');
  try {
    const r = await fetch('/api/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `${it.title}. ${it.gist || ''}` }) });
    const d = await r.json();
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
    const r = await fetch('/api/live', { cache: 'no-store' }); const d = await r.json();
    if (d.ok) { live = d; const seen = store.get('liveSeen', 0); $('#liveDot').hidden = !(seen && d.items.some((it) => Date.parse(it.published) > seen)); }
  } catch {}
}

/* ---------------- saved ---------------- */
function renderSaved() {
  const list = savedList();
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
function renderWords() {
  const words = store.get('words', []);
  $('#wordsCount').textContent = `${words.length} collected`;
  $('#quizBtn').disabled = words.length < 4;
  $('#wordList').innerHTML = words.map((w) => `<li class="word-item"><div class="term">${esc(w.term)}</div><p class="def">${esc(w.definition)}</p>${w.inContext ? `<p class="ctx">“${highlightWord(w.inContext, w.term)}”</p>` : ''}<div class="from">${esc(new Date(w.date + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}, from “${esc(w.headline)}”</div></li>`).join('') || '<div class="empty"><h2 class="h2">No words yet</h2><p>Each story in the show teaches one level-up word. They collect here.</p></div>';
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
    <div class="qfoot"><span>${quizScore} of ${quizN} right</span><button class="btn btn-small btn-ghost" id="quizDone" type="button">Done</button></div>`;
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
    toast('Saved. Starts with the next show.');
  } catch { toast('That setting didn’t save. Try again.'); }
}
async function loadPrefs() {
  try { const d = await (await fetch('/api/prefs', { cache: 'no-store' })).json(); if (d.ok) { store.set('count', d.prefs.count); store.set('voice', d.prefs.voice); renderSettings(); } } catch {}
}
$('#autoOffline').addEventListener('change', (e) => store.set('autoOffline', e.target.checked));
$('#downloadNow').addEventListener('click', () => cacheAudio(true));
async function buildNow(btn) {
  btn.disabled = true; $('#buildMsg').textContent = 'Building today’s show. This takes about five minutes; you can keep using the app.';
  try {
    const r = await fetch('/api/build', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'full', voice: store.get('voice', 'gemini-aoede'), count: store.get('count', 14) }) });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error);
    $('#buildMsg').textContent = `Built: ${d.stories} stories, ${mins(d.totalSeconds)} minutes.`;
    toast('Today’s show is ready'); store.set('progress', null);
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
showView(startView || (['today', 'live', 'saved', 'words'].includes(remembered) ? remembered : 'today'));
if (location.hash.startsWith('#story-')) history.replaceState(null, '', location.pathname + location.search);
loadBriefing();
setTimeout(checkLiveDot, 2500);
setInterval(() => { if (document.visibilityState === 'visible') checkLiveDot(); }, 10 * 60e3);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && briefing && briefing.date !== new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date())) loadBriefing();
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

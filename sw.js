// Plugged In service worker: app shell offline, and today's audio served from
// the phone (with byte ranges, which iOS needs for <audio>).
const SHELL = 'pi-shell-v67';
const AUDIO = 'pi-audio-v1';
const SHELL_FILES = ['/', '/brief-link.js', '/app.js', '/device-player.js', '/kokoro-worker.js', '/experience.js', '/app.css', '/manifest.webmanifest', '/words5.json', '/icons/logo.svg', '/icons/icon-192.png', '/icons/icon-512.png', ...['top', 'politics', 'houston', 'tech', 'money', 'culture', 'sports', 'intro', 'drive', 'lightning', 'outro'].map((a) => `/icons/art/${a}.jpg`)];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pi-shell-') && k!==SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function rangeResponse(cached, rangeHeader) {
  if (!rangeHeader || cached.type === 'opaque') return cached;
  const buf = await cached.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
  const size = buf.byteLength;
  let start = m && m[1] ? +m[1] : 0;
  let end = m && m[2] ? +m[2] : size - 1;
  if (!m || (!m[1] && !m[2])) return cached;
  if (!m[1] && m[2]) { start = size - +m[2]; end = size - 1; }
  end = Math.min(end, size - 1);
  if (start > end || start >= size) return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'content-type': cached.headers.get('content-type') || 'audio/mpeg',
      'content-range': `bytes ${start}-${end}/${size}`,
      'content-length': String(end - start + 1),
      'accept-ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Audio from Blob storage: phone copy first.
  if (/\.blob\.vercel-storage\.com$/.test(url.hostname) && /\.(mp3|wav|ogg)$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(AUDIO);
      const hit = await cache.match(req.url);
      if (hit) return rangeResponse(hit, req.headers.get('range'));
      return fetch(req);
    })());
    return;
  }

  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  // App shell: network first so updates land, cache when offline.
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-store' });
      if (res.ok && (req.mode === 'navigate' || SHELL_FILES.includes(url.pathname))) {
        const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req.mode === 'navigate' ? '/' : req, copy));
      }
      return res;
    } catch {
      return (await caches.match(req.mode === 'navigate' ? '/' : req)) || new Response('Offline', { status: 503 });
    }
  })());
});

// Morning alerts.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Plugged In', {
    body: d.body || '', tag: d.tag || 'plugged-in', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: d.url || '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.location.origin));
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});

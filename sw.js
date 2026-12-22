/* The Rebbe's Waze - opens instantly from the phone's memory.
   Pages and app files are shown from the saved copy right away, and a fresh copy is
   fetched quietly in the background for next time. Live data (contacts, sign-in,
   payments, map tiles) is never stored here and always comes from the internet. */
const PAGES = 'rw-pages-v1';
const FILES = 'rw-files-v1';
const KEEP = [PAGES, FILES];

/* outside files that are safe to keep (fixed versions of libraries and fonts) */
const SAFE_HOSTS = ['www.gstatic.com', 'unpkg.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const pageKey = url => new Request(url.origin + url.pathname);

async function fresh(cacheName, key, req) {
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) {
    const c = await caches.open(cacheName);
    await c.put(key, res.clone());
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* the app's own pages: show the saved copy at once, refresh it in the background */
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    if (/\.(apk|pdf|zip)$/i.test(url.pathname) || url.searchParams.has('nosw')) return;
    const key = pageKey(url);
    e.respondWith((async () => {
      const saved = await caches.match(key, { cacheName: PAGES });
      const update = fresh(PAGES, key, req).catch(() => null);
      if (saved) { e.waitUntil(update); return saved; }
      const net = await update;
      return net || Response.error();
    })());
    return;
  }

  /* fixed library and font files: saved copy first, refreshed in the background */
  if (SAFE_HOSTS.includes(url.hostname) && !/firestore|identitytoolkit|securetoken/.test(url.pathname)) {
    e.respondWith((async () => {
      const saved = await caches.match(req, { cacheName: FILES });
      const update = fresh(FILES, req, req).catch(() => null);
      if (saved) { e.waitUntil(update); return saved; }
      return (await update) || Response.error();
    })());
    return;
  }

  /* the app's own small files (icons, logo, manifest) */
  if (url.origin === self.location.origin && /\.(png|jpg|jpeg|svg|webp|ico|webmanifest|json|woff2?)$/i.test(url.pathname) && !url.pathname.includes('/.well-known/')) {
    e.respondWith((async () => {
      const saved = await caches.match(req, { cacheName: FILES });
      const update = fresh(FILES, req, req).catch(() => null);
      if (saved) { e.waitUntil(update); return saved; }
      return (await update) || Response.error();
    })());
  }
  /* everything else (contacts, sign-in, payments, map tiles, emails) goes straight to the internet */
});

/* Noteo on the phone: opens without network, and the piano sounds are read from the phone after the first time. */
const KEEP = 'noteo-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n !== KEEP).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
const store = async (req, res) => { if (res.ok && res.status === 200) { const c = await caches.open(KEEP); await c.put(req, res.clone()); } return res; };
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || req.headers.has('range')) return;
  // files whose content never changes under the same name: the saved copy first
  if (/^\/(assets|instruments)\//.test(url.pathname)) { e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => store(req, res)))); return; }
  // the page and the pictures: always the newest, the saved copy only without network
  if (req.mode === 'navigate' || /^\/(noteo|sfx)\//.test(url.pathname) || /\.(webmanifest|png)$/.test(url.pathname)) {
    const key = req.mode === 'navigate' ? '/' : req;
    e.respondWith(fetch(req).then((res) => store(key, res)).catch(() => caches.match(key).then((hit) => hit || Response.error())));
  }
});

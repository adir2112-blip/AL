/* TEMPORARY family trip page — offline copy of the shell and of the document images.
   Shared data (Supabase rpc, POST) always goes to the network; the page keeps the last
   copy of the trip in localStorage. Signed document URLs are cached under the path
   without the signature, so an image seen once opens again without signal. */
const C = 'trip-prague-v2';
const SHELL = ['./', 'trip.css?v=2', 'trip.js?v=3', 'fonts/fonts.css', 'icon-192.png', 'icon.svg'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('trip-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (/\.supabase\.co$/.test(u.hostname) && u.pathname.startsWith('/storage/v1/object/sign/trip-docs/')) {
    const key = u.origin + u.pathname;
    e.respondWith(fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const cl = res.clone(); caches.open(C).then(c => c.put(key, cl)); } return res; })
      .catch(() => caches.match(key).then(m => m || Response.error())));
    return;
  }
  if (u.origin !== location.origin || !u.pathname.startsWith('/trip/')) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cl = res.clone(); caches.open(C).then(c => c.put('./', cl)); } return res; })
      .catch(() => caches.match('./').then(m => m || Response.error())));
    return;
  }
  e.respondWith(caches.open(C).then(c => c.match(r).then(m => {
    const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; });
    return m ? (net.catch(() => m), m) : net;
  })));
});

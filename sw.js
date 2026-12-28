// Aplikacija: mreža prvo, ali najviše 2,5 s; ako mreža kasni (slab signal), odmah spremljena kopija, a nova se tiho sprema za sljedeći put.
// Biblioteke i fontovi s CDN-a se ne mijenjaju: spremljena kopija prvo.
// Pločice karte: spremljena odmah, nova se tiho dohvaća u pozadini; ostaju i nakon nove verzije.
const CACHE = 'af-v149';
const TILES = 'af-tiles-1';
const MLC = 'af-ml-1';
const IMGC = 'af-img-1'; // slike enciklopedije: preuzmu se jednom i ostaju i kad se aplikacija ažurira
const MAXT = 3000;
const SHELL = ['./', './index.html', './manifest.json', './icon2-192.png', './logo.webp', './logo-round.webp', './logo-af.webp', './logo-splash.webp', './data/dhmz.json',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.css'];
const TILEHOSTS = ['server.arcgisonline.com', 'tile.openstreetmap.org', 'ows.emodnet-bathymetry.eu', 'tiles.openseamap.org'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
async function fishPrecache() { try { const c = await caches.open(IMGC); const r = await fetch('./img/fish/credits.json', { cache: 'no-cache' }); if (!r.ok) return; await c.put('./img/fish/credits.json', r.clone());
  const cr = await r.json(), keep = new Set(); for (const k in cr) { const u = './' + cr[k].img; keep.add(new URL(u, self.location).pathname); if (!(await c.match(u))) { try { const x = await fetch(u); if (x.ok) await c.put(u, x); } catch (e) {} } }
  for (const q of await c.keys()) { const pth = new URL(q.url).pathname; if (pth.endsWith('.jpg') && !keep.has(pth)) await c.delete(q); } } catch (e) {} }
self.addEventListener('activate', e => { e.waitUntil(fishPrecache()); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== TILES && k !== MLC && k !== IMGC).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
let puts = 0;
async function trim() { const c = await caches.open(TILES); const ks = await c.keys(); for (let i = 0; i < ks.length - MAXT; i++) await c.delete(ks[i]); }
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (TILEHOSTS.includes(u.hostname) && !u.search.includes('GetFeatureInfo')) {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then(r => { if (r.ok) { c.put(e.request, r.clone()); if (++puts % 100 === 0) trim(); } return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  const mine = u.origin === location.origin;
  // Prepoznavanje riba (velike datoteke): preuzme se jednom i ostaje spremljeno.
  if (mine && u.pathname.includes('/img/fish/') && u.pathname.endsWith('.jpg')) {
    e.respondWith(caches.open(IMGC).then(async c => { const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
    return;
  }
  if (mine && u.pathname.includes('/ml/')) {
    e.respondWith(caches.open(MLC).then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
    return;
  }
  const lib = u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  if (lib) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; })));
    return;
  }
  if (!mine) return;
  const json = u.pathname.endsWith('.json');
  e.respondWith((async () => {
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; });
    const cached = caches.match(e.request, { ignoreSearch: true });
    const timeout = new Promise(res => setTimeout(res, json ? 4000 : 2500));
    try {
      const first = await Promise.race([net.catch(() => null), timeout]);
      if (first) return first;
      const hit = await cached; if (hit) return hit;
      return await net;
    } catch (err) { const hit = await cached; if (hit) return hit; throw err; }
  })());
});

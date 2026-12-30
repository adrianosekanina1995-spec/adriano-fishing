// Aplikacija: mreža prvo, ali najviše 2,5 s; ako mreža kasni (slab signal), odmah spremljena kopija, a nova se tiho sprema za sljedeći put.
// Biblioteke i fontovi s CDN-a se ne mijenjaju: spremljena kopija prvo.
// Pločice karte: spremljena odmah, nova se tiho dohvaća u pozadini; ostaju i nakon nove verzije.
const CACHE = 'af-v173';
const TILES = 'af-tiles-1';
const MLC = 'af-ml-1';
const IMGC = 'af-img-1'; // slike enciklopedije: preuzmu se jednom i ostaju i kad se aplikacija ažurira
const MAXT = 15000;
const KEEP = 'af-tiles-keep'; // pločice oko spremljenih pozicija: ne brišu se kad se ostala karta čisti
const MAXK = 8000;
const SHELL = ['./', './index.html', './manifest.json', './icon2-192.png', './logo.webp', './logo-round.webp', './logo-af.webp', './logo-splash.webp', './data/dhmz.json',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/leaflet.markercluster.js', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet.markercluster/1.5.3/MarkerCluster.css'];
const TILEHOSTS = ['server.arcgisonline.com', 'tile.openstreetmap.org', 'ows.emodnet-bathymetry.eu', 'tiles.openseamap.org'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
async function fishPrecache() { try { const c = await caches.open(IMGC); const r = await fetch('./img/fish/credits.json', { cache: 'no-cache' }); if (!r.ok) return; await c.put('./img/fish/credits.json', r.clone());
  const cr = await r.json(), keep = new Set(); for (const k in cr) { const u = './' + cr[k].img; keep.add(new URL(u, self.location).pathname); if (!(await c.match(u))) { try { const x = await fetch(u); if (x.ok) await c.put(u, x); } catch (e) {} } }
  for (const q of await c.keys()) { const pth = new URL(q.url).pathname; if (pth.endsWith('.jpg') && !keep.has(pth)) await c.delete(q); } } catch (e) {} }
self.addEventListener('activate', e => { e.waitUntil(fishPrecache()); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== TILES && k !== KEEP && k !== MLC && k !== IMGC).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
let puts = 0;
async function trim() { for (const [n, m] of [[TILES, MAXT], [KEEP, MAXK]]) { const c = await caches.open(n); const ks = await c.keys(); for (let i = 0; i < ks.length - m; i++) await c.delete(ks[i]); } }
// Spremljene pozicije čitam iz baze aplikacije (samo čitanje; ako baza još ne postoji, ne diram je).
let SP = null, spAt = 0;
function spotsLoad() {
  if (SP && Date.now() - spAt < 3e5) return Promise.resolve(SP);
  return new Promise(res => { let r; try { r = indexedDB.open('adrianofishing'); } catch (e) { return res(SP || []); }
    r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (e) {} };
    r.onerror = () => res(SP || []);
    r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains('s')) { d.close(); return res(SP || []); }
      const q = d.transaction('s').objectStore('s').getAll(); q.onsuccess = () => { SP = (q.result || []).filter(x => x && x.lat != null && x.lng != null).map(x => [+x.lat, +x.lng]); spAt = Date.now(); d.close(); res(SP); }; q.onerror = () => { d.close(); res(SP || []); }; };
  });
}
const t2lng = (x, z) => x / 2 ** z * 360 - 180, t2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(Math.sinh(n)); };
const m2lng = m => m / 20037508.34 * 180, m2lat = m => 180 / Math.PI * (2 * Math.atan(Math.exp(m / 20037508.34 * Math.PI)) - Math.PI / 2);
function tileBox(u) { // [s, w, n, e, z] ili null
  let m = u.pathname.match(/\/tile\/(\d+)\/(\d+)\/(\d+)/); let z, x, y;
  if (m) { z = +m[1]; y = +m[2]; x = +m[3]; }
  else if ((m = u.pathname.match(/\/(\d+)\/(\d+)\/(\d+)\.png$/))) { z = +m[1]; x = +m[2]; y = +m[3]; }
  else { const b = (u.searchParams.get('bbox') || u.searchParams.get('BBOX') || '').split(',').map(Number); if (b.length !== 4 || b.some(isNaN)) return null;
    const w = m2lng(b[0]), e = m2lng(b[2]); return [m2lat(b[1]), w, m2lat(b[3]), e, Math.round(Math.log2(360 / Math.max(1e-9, e - w)))]; }
  return [t2lat(y + 1, z), t2lng(x, z), t2lat(y, z), t2lng(x + 1, z), z];
}
async function nearSpot(u) { const b = tileBox(u); if (!b || b[4] < 11) return false; const sp = await spotsLoad(); const d = .012; // ~1 km
  return sp.some(([la, ln]) => la >= b[0] - d && la <= b[2] + d && ln >= b[1] - d && ln <= b[3] + d); }
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (TILEHOSTS.includes(u.hostname) && !u.search.includes('GetFeatureInfo')) {
    e.respondWith((async () => {
      const ck = await caches.open(KEEP), ct = await caches.open(TILES);
      const hit = (await ck.match(e.request)) || (await ct.match(e.request));
      const net = fetch(e.request).then(async r => { if (r.ok) { const cp = r.clone(); const keep = await nearSpot(u).catch(() => false);
        if (keep) { await ck.put(e.request, cp); ct.delete(e.request); } else await ct.put(e.request, cp); if (++puts % 100 === 0) trim(); } return r; }).catch(() => hit);
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net;
    })());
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

// Mreža prvo za samu aplikaciju, tako da nova verzija stigne čim je objavljena; bez mreže radi iz spremljene kopije.
// Pločice karte koje si već pregledao spremaju se zasebno i ostaju i nakon nove verzije, pa karta radi i bez interneta.
const CACHE = 'af-v71';
const TILES = 'af-tiles-1';
const MAXT = 3000;
const SHELL = ['./', './index.html', './manifest.json', './icon2-192.png', './logo.webp', './logo-round.webp', './logo-af.webp', './logo-splash.webp', './data/dhmz.json',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];
const TILEHOSTS = ['a.basemaps.cartocdn.com', 'b.basemaps.cartocdn.com', 'c.basemaps.cartocdn.com', 'd.basemaps.cartocdn.com', 'server.arcgisonline.com', 'tile.openstreetmap.org', 'ows.emodnet-bathymetry.eu', 'tiles.openseamap.org'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
let puts = 0;
async function trim() { const c = await caches.open(TILES); const ks = await c.keys(); for (let i = 0; i < ks.length - MAXT; i++) await c.delete(ks[i]); }
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (TILEHOSTS.includes(u.hostname) && !u.search.includes('GetFeatureInfo')) {
    // Spremljena pločica odmah, nova se tiho dohvaća u pozadini.
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then(r => { if (r.ok) { c.put(e.request, r.clone()); if (++puts % 100 === 0) trim(); } return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  const mine = u.origin === location.origin;
  const lib = u.hostname === 'cdnjs.cloudflare.com' || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  if (!(mine || lib)) return;
  e.respondWith(fetch(e.request, mine ? { cache: 'no-cache' } : undefined).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: mine && u.pathname.endsWith('.json') })));
});

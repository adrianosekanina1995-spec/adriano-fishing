"""Skida obalne točke (uvale, rtovi, otoci, plaže, tvrđave, svjetionici, molovi, lučice,
istezališta) za hrvatsku obalu iz OpenStreetMapa (Overpass) u data/coast.json."""
import json, time, urllib.parse, urllib.request, math, os

HOSTS = ['https://overpass-api.de/api/interpreter',
         'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
         'https://overpass.private.coffee/api/interpreter']
S, N, W, E, STEP = 42.3, 45.7, 13.4, 19.5, 0.5

def q(bb):
    return (f'[out:json][timeout:90][bbox:{bb}];way["natural"="coastline"]->.c;'
            '(nwr["natural"~"^(bay|cape|beach)$"]["name"];nwr["place"~"^(islet|island)$"]["name"];'
            'nwr["man_made"="lighthouse"];nwr["man_made"~"^(pier|breakwater)$"]["name"];'
            'nwr["leisure"~"^(marina|beach_resort)$"]["name"];nwr["leisure"="slipway"];'
            'nwr["historic"~"^(fort|castle|fortress)$"]["name"](around.c:500););out center tags qt;')

def kind(t):
    n, p, h, m, l = t.get('natural'), t.get('place'), t.get('historic', ''), t.get('man_made'), t.get('leisure')
    if n == 'bay': return 'bay'
    if n == 'cape': return 'cape'
    if p in ('islet', 'island'): return p
    if h in ('fort', 'castle', 'fortress'): return 'fort'
    if m == 'lighthouse': return 'lighthouse'
    if l == 'marina' or t.get('harbour') == 'yes': return 'marina'
    if n == 'beach' or l == 'beach_resort': return 'beach'
    if l == 'slipway': return 'slipway'
    if m in ('breakwater', 'pier'): return m
    return None

def get(bb):
    data = urllib.parse.urlencode({'data': q(bb)}).encode()
    for attempt in range(3):
        for h in HOSTS:
            try:
                req = urllib.request.Request(h, data=data, headers={'User-Agent': 'AdrianoFishing/1.0 (github.com/adrianosekanina1995-spec)'})
                with urllib.request.urlopen(req, timeout=120) as r:
                    return json.load(r).get('elements', [])
            except Exception as e:
                print('  greška', h, e)
                time.sleep(5)
    return None

items, seen, failed = [], set(), 0
lat = S
while lat < N - 1e-9:
    lon = W
    while lon < E - 1e-9:
        bb = f'{lat:.2f},{lon:.2f},{lat+STEP:.2f},{lon+STEP:.2f}'
        els = get(bb)
        if els is None:
            failed += 1
        else:
            for e in els:
                t = e.get('tags', {}); k = kind(t)
                la = e.get('lat') or (e.get('center') or {}).get('lat'); lo = e.get('lon') or (e.get('center') or {}).get('lon')
                if not k or la is None: continue
                n = (t.get('name:hr') or t.get('name') or '')[:40]
                key = (k, n, round(la, 3), round(lo, 3))
                if key in seen: continue
                seen.add(key); items.append([k, round(la, 5), round(lo, 5), n])
            print(bb, len(els))
        time.sleep(2)
        lon += STEP
    lat += STEP

old = []
if os.path.exists('data/coast.json'):
    try: old = json.load(open('data/coast.json')).get('items', [])
    except Exception: pass
if failed > 6 and len(items) < len(old):
    print('Previše neuspjelih upita, zadržavam stare podatke'); raise SystemExit(0)
items.sort(key=lambda x: (x[1], x[2]))
json.dump({'at': int(time.time()), 'items': items}, open('data/coast.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('Ukupno', len(items), 'neuspjelih', failed)

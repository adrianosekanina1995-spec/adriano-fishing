# Dohvaća glavnu sliku s Wikipedije za svaku vrstu, ali samo ako je na Wikimedia Commonsu pod slobodnom licencom.
import json, re, io, os, urllib.request, urllib.parse, unicodedata, html
os.makedirs('img/fish', exist_ok=True)
from PIL import Image
UA = {'User-Agent': 'AdrianoFishingApp/1.0 (https://adrianosekanina1995-spec.github.io/adriano-fishing/; image credits)'}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()
def api(base, **p):
    p.update(format='json'); return json.loads(get(base + '?' + urllib.parse.urlencode(p)))
def slug(n): return re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', n).encode('ascii', 'ignore').decode().lower()).strip('-')
def clean(s): return html.unescape(re.sub(r'<[^>]+>', '', s or '')).strip()
OK = re.compile(r'^(CC BY(-SA)? [0-9.]+|CC BY(-SA)?|CC0|Public domain|PD.*)$', re.I)
species = json.load(open('scripts/fishimg.json', encoding='utf-8'))
try: credits = json.load(open('img/fish/credits.json', encoding='utf-8'))
except Exception: credits = {}
override = {}
try: override = json.load(open('scripts/fishimg_override.json', encoding='utf-8'))
except Exception: pass
for name, sci in species.items():
    if credits.get(name, {}).get('own'): print('Vlastita slika, preskačem', name); continue
    try:
        fname = override.get(name)
        if not fname:
            r = api('https://en.wikipedia.org/w/api.php', action='query', redirects=1, titles=sci, prop='pageimages', piprop='name', pilicense='free')
            pg = next(iter(r['query']['pages'].values())); fname = pg.get('pageimage')
        if not fname: print('NEMA slike', name); continue
        r = api('https://commons.wikimedia.org/w/api.php', action='query', titles='File:' + fname, prop='imageinfo', iiprop='url|extmetadata', iiurlwidth=900)
        pg = next(iter(r['query']['pages'].values()))
        if 'imageinfo' not in pg: print('Nije na Commonsu', name, fname); continue
        ii = pg['imageinfo'][0]; md = ii.get('extmetadata', {})
        lic = clean(md.get('LicenseShortName', {}).get('value'))
        if not OK.match(lic): print('Licenca ne odgovara', name, fname, lic); continue
        im = Image.open(io.BytesIO(get(ii.get('thumburl') or ii['url']))).convert('RGB')
        im.thumbnail((900, 900)); out = 'img/fish/' + slug(name) + '.jpg'; im.save(out, 'JPEG', quality=82)
        credits[name] = {'img': out, 'file': fname, 'author': clean(md.get('Artist', {}).get('value'))[:120] or 'nepoznat autor',
                         'license': lic, 'licenseUrl': clean(md.get('LicenseUrl', {}).get('value')), 'src': ii.get('descriptionurl'), 'sci': sci}
        print('OK', name, fname, lic)
    except Exception as e: print('Greška', name, e)
json.dump(credits, open('img/fish/credits.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

"""Preuzima javne DHMZ podatke (Otvorena dozvola RH) i sprema data/dhmz.json.
Izvori: vrijeme.hr/more_n.xml (temperatura mora), vrijeme.hr/hrvatska_n.xml (postaje),
prognoza.hr/jadran_h.xml (pomorska prognoza za Jadran)."""
import json, os, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone

OUT = 'data/dhmz.json'
UA = {'User-Agent': 'adriano-fishing (GitHub Actions)'}
# Približne koordinate postaja za temperaturu mora (more_n.xml ih nema).
SEA = {'božava': (44.14, 14.91), 'crikvenica': (45.17, 14.69), 'dubrovnik': (42.64, 18.11), 'hvar': (43.17, 16.44),
       'komiža': (43.04, 16.09), 'mali losinj': (44.53, 14.47), 'mali lošinj': (44.53, 14.47), 'malinska': (45.12, 14.53),
       'mljet-malo jezero': (42.78, 17.36), 'mljet-veliko jezero': (42.77, 17.37), 'mljet-otvoreno more': (42.75, 17.35),
       'opatija': (45.34, 14.31), 'pula': (44.87, 13.84), 'rab': (44.76, 14.76), 'rovinj': (45.04, 13.62), 'split': (43.51, 16.44),
       'šibenik': (43.73, 15.89), 'zadar': (44.12, 15.22), 'makarska': (43.30, 17.02), 'senj': (44.99, 14.90), 'bakar': (45.30, 14.53),
       'ploče': (43.05, 17.43), 'poreč': (45.23, 13.59), 'umag': (45.43, 13.52), 'kaštela': (43.55, 16.35), 'gruž': (42.66, 18.09),
       'korčula': (42.96, 17.13), 'vis': (43.06, 16.18), 'lastovo': (42.77, 16.90), 'palagruža': (42.39, 16.26)}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return ET.fromstring(r.read())

def txt(e, tag):
    x = e.find(tag) if e is not None else None
    return (x.text or '').strip() if x is not None and x.text else ''

def num(s):
    try: return float(s.replace(',', '.'))
    except Exception: return None

def coords(name):
    n = name.lower().rstrip('*').strip()
    for k, v in SEA.items():
        if n.startswith(k): return v
    return None

old = {}
if os.path.exists(OUT):
    try: old = json.load(open(OUT, encoding='utf-8'))
    except Exception: old = {}
out = dict(old)

try:
    root = get('https://vrijeme.hr/more_n.xml')
    rows = root.findall('Podatci')
    hours = [(t.text or '').strip() for t in rows[0].findall('Termin')]
    more = []
    for r in rows[1:]:
        name = txt(r, 'Postaja').rstrip('*').strip()
        vals = [(t.text or '').strip() for t in r.findall('Termin')]
        pairs = [(h, num(v)) for h, v in zip(hours, vals) if num(v) is not None]
        c = coords(name)
        if pairs and c:
            more.append({'ime': name, 'lat': c[0], 'lon': c[1], 'sat': pairs[-1][0], 'temp': pairs[-1][1]})
    if more: out['more'] = {'datum': txt(root, 'Datum'), 'postaje': more}
except Exception as e:
    print('more:', e)

try:
    root = get('https://vrijeme.hr/hrvatska_n.xml')
    dt = root.find('DatumTermin')
    st = []
    for g in root.findall('Grad'):
        p = g.find('Podatci'); lat, lon = num(txt(g, 'Lat')), num(txt(g, 'Lon'))
        if p is None or lat is None or lon is None: continue
        st.append({'ime': txt(g, 'GradIme'), 'lat': lat, 'lon': lon, 'temp': num(txt(p, 'Temp')), 'vlaga': num(txt(p, 'Vlaga')),
                   'tlak': num(txt(p, 'Tlak')), 'tlakTend': num(txt(p, 'TlakTend')), 'vjetarSmjer': txt(p, 'VjetarSmjer'),
                   'vjetarMs': num(txt(p, 'VjetarBrzina')), 'vrijeme': txt(p, 'Vrijeme')})
    if st: out['postaje'] = {'datum': txt(dt, 'Datum'), 'sat': txt(dt, 'Termin'), 'lista': st}
except Exception as e:
    print('postaje:', e)

try:
    root = get('https://prognoza.hr/jadran_h.xml')
    prog, cur = [], None
    for el in root:
        if el.tag == 'Prognoza_naslov': cur = (el.text or '').strip()
        elif el.tag == 'Prognoza_tekst': prog.append({'naslov': cur or '', 'tekst': (el.text or '').strip()})
    out['jadran'] = {'naslov': txt(root, 'Naslov'), 'upozorenje': txt(root.find('Upozorenje'), 'Upozorenje_tekst'),
                     'stanje': txt(root.find('Stanje'), 'Stanje_tekst'), 'prognoza': prog}
except Exception as e:
    print('jadran:', e)

strip = lambda d: {k: v for k, v in d.items() if k != 'preuzeto'}
if strip(out) != strip(old):
    out['preuzeto'] = datetime.now(timezone.utc).isoformat(timespec='minutes')
    os.makedirs('data', exist_ok=True)
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('spremljeno')
else:
    print('bez promjena')

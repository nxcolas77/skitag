"""Alle Skigebiete der Alpen für die Karte -> alps/areas.json und alps/<id>.json (Pisten, Lifte, Snowparks).
Daten: OpenSkiData / OpenSkiMap.org, © OpenStreetMap-Mitwirkende (ODbL), Skimap.org. Download: https://openskidata.org
Aufruf: python3 -I tools/build_alps.py <Ordner mit ski_areas/runs/lifts.geojson> alps/

areas.json: {"at": Datum, "a": [[id, Name, lat, lon, blau, rot, schwarz, tal, berg, Lifte, Region, Website, Parks, [W,S,O,N], [andere Namen]]]}
<id>.json:  {"p": [[Name, Nummer, Farbe, Linie]], "l": [[Name, Art, Linie]], "k": [[Name, lat, lon]]}
Linie: [lat, lon, dlat, dlon, ...] in 1/100000 Grad, ab dem zweiten Punkt Unterschiede."""
import json, math, os, re, sys, time
from collections import defaultdict
from multiprocessing import Pool

SRC, OUT = sys.argv[1], sys.argv[2]
OWN = set(re.findall(r'"id": "(\w{10})"', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'resorts.js')).read()))  # Gebiete mit Empfehlung behalten immer ihren Eintrag
MIN_KM, SAME = 1.5, .8  # kleinste Gebiete weglassen; Teilgebiet = 80 % der Pisten gehören zu einem größeren Gebiet
# Grober Umriss der Alpen (lon, lat): Schwarzwald, Jura, Bayerischer Wald und Apennin bleiben draußen
ALPS = [(5.35, 44.0), (5.3, 45.2), (5.75, 45.75), (6.1, 46.15), (6.75, 46.45), (7.2, 46.65), (8.0, 47.0), (8.6, 47.25), (9.3, 47.5), (9.9, 47.75),
        (11.0, 47.85), (12.5, 47.9), (13.3, 48.0), (14.6, 48.0), (15.6, 48.05), (16.2, 47.85), (16.2, 47.2), (15.7, 46.4), (14.6, 46.1), (13.6, 45.95),
        (12.4, 45.95), (11.5, 45.6), (10.2, 45.65), (9.0, 45.75), (8.0, 45.35), (7.4, 44.9), (7.7, 44.1), (7.3, 43.85), (6.5, 43.85)]
DIFF = {'novice': 'b', 'easy': 'b', 'intermediate': 'r', 'advanced': 's', 'expert': 's', 'freeride': 'x', 'extreme': 'x'}
CC = {'AT': 'Österreich', 'DE': 'Deutschland', 'CH': 'Schweiz', 'IT': 'Italien', 'FR': 'Frankreich', 'SI': 'Slowenien', 'LI': 'Liechtenstein'}
RG = {'Tyrol': 'Tirol', 'Carinthia': 'Kärnten', 'Styria': 'Steiermark', 'Lower Austria': 'Niederösterreich', 'Upper Austria': 'Oberösterreich', 'Bavaria': 'Bayern',
      'South Tyrol': 'Südtirol', 'Bolzano': 'Südtirol', 'Trentino-Alto Adige': 'Trentino-Südtirol', 'Trentino-South Tyrol': 'Trentino-Südtirol', 'Grisons': 'Graubünden', 'Graubunden': 'Graubünden', 'Valais': 'Wallis',
      'Lombardy': 'Lombardei', 'Piedmont': 'Piemont', 'Aosta Valley': 'Aostatal', 'Veneto': 'Venetien', 'Bern': 'Bern', 'Saint Gallen': 'St. Gallen', 'Lucerne': 'Luzern', 'Friuli-Venezia Giulia': 'Friaul-Julisch Venetien', 'Vaud': 'Waadt', 'Fribourg': 'Freiburg', 'Ticino': 'Tessin', 'Bolzano/Bozen': 'Südtirol', 'Trento': 'Trentino', "Valle D'Aosta": 'Aostatal', 'Turin': 'Piemont', 'Cuneo': 'Piemont', 'Verbano-Cusio-Ossola': 'Piemont', 'Biella': 'Piemont', 'Vercelli': 'Piemont',
      'Sondrio': 'Lombardei', 'Bergamo': 'Lombardei', 'Brescia': 'Lombardei', 'Lecco': 'Lombardei', 'Como': 'Lombardei', 'Vicenza': 'Venetien', 'Belluno': 'Venetien', 'Udine': 'Friaul', 'Pordenone': 'Friaul', 'Upper Carniola': '', 'Savinja': '', 'Drava': '', 'Central Slovenia': '', 'Gorizia': '', 'Zurich': 'Zürich', 'Liechtenstein': ''}
def clean(n):  # Südtirol: "Kronplatz - Plan de Corones, Kronplatz, Plan de Corones" -> Kronplatz
    q = n.split(', '); return q[1] if len(q) > 1 and q[1] in q[0] else q[0]
def together(L):  # Anteil der Strecken im größten zusammenhängenden Stück (Raster ~1 km)
    C = defaultdict(int)
    for ln in L:
        y = x = 0
        for k in range(0, len(ln), 2): y += ln[k]; x += ln[k + 1]; C[(y // 900, x // 1300)] += 1
    best, left = 0, set(C)
    while left:
        st = [left.pop()]; n = 0
        while st:
            c = st.pop(); n += C[c]
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    q = (c[0] + a, c[1] + b)
                    if q in left: left.remove(q); st.append(q)
        best = max(best, n)
    return best / max(1, sum(C.values()))

def inside(x, y):
    o, j = False, ALPS[-1]
    for i in ALPS:
        if (i[1] > y) != (j[1] > y) and x < (j[0] - i[0]) * (y - i[1]) / (j[1] - i[1]) + i[0]: o = not o
        j = i
    return o
def m(a, b): return 6371000 * math.hypot(math.radians(b[0] - a[0]) * math.cos(math.radians(a[1])), math.radians(b[1] - a[1]))
def simplify(p, eps=7):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; k = math.cos(math.radians(a[1])); dx, dy = (b[0] - a[0]) * k, b[1] - a[1]; L = dx * dx + dy * dy; best = at = 0
    for i in range(1, len(p) - 1):
        x, y = (p[i][0] - a[0]) * k, p[i][1] - a[1]; t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0
        d = math.hypot(x - t * dx, y - t * dy) * 111195
        if d > best: best, at = d, i
    return [a, b] if best < eps else simplify(p[:at + 1], eps)[:-1] + simplify(p[at:], eps)
def enc(p):
    q = [(round(c[1] * 1e5), round(c[0] * 1e5)) for c in simplify(p)]; out = [*q[0]]
    for a, b in zip(q, q[1:]): out += [b[0] - a[0], b[1] - a[1]]
    return out
def lines(g): return [g['coordinates']] if g['type'] == 'LineString' else g['coordinates'] if g['type'] == 'MultiLineString' else []
def ring(g): return g['coordinates'][0] if g['type'] == 'Polygon' else g['coordinates'][0][0] if g['type'] == 'MultiPolygon' else None
def feats(fn, s, e):
    with open(fn, 'rb') as f:
        f.seek(s)
        if s: f.readline()
        while f.tell() <= e:
            l = f.readline()
            if not l: break
            if l.startswith(b'{"geometry"'): yield json.loads(l.strip().rstrip(b','))
def job(a):
    fn, kind, s, e, ids = a; out = []
    for f in feats(fn, s, e):
        p = f['properties']; g = f['geometry']
        ar = [x for x in ((q.get('properties') or q)['id'] for q in p['skiAreas']) if x in ids]
        if not ar or p.get('status') not in (None, 'operating'): continue
        nm = (p.get('name') or '').strip()
        if kind == 'l':
            if any(w in nm.lower() for w in ('rojekt', 'project')): continue
            for c in lines(g): out.append((ar, 'l', nm, p['liftType'], enc(c), 0))
            continue
        if 'snow_park' in p['uses']:
            c = ring(g) or (lines(g) or [None])[0]
            if c: out.append((ar, 'k', nm, round(sum(x[1] for x in c) / len(c), 5), round(sum(x[0] for x in c) / len(c), 5), 0))
        if 'downhill' in p['uses']:
            for c in lines(g):
                km = sum(m(a, b) for a, b in zip(c, c[1:])) / 1000
                out.append((ar, 'p', nm, (p.get('ref') or '').strip(), DIFF.get(p['difficulty'], 'u'), enc(c), km, p['id']))
    return out

def main():
    A = {}
    for f in feats(SRC + '/ski_areas.geojson', 0, 1 << 60):
        p = f['properties']
        if 'downhill' not in (p.get('activities') or []) or p['status'] != 'operating' or not p.get('name'): continue
        c = p.get('viewportHint', {}).get('center')
        if not c or not inside(*c): continue
        st = p.get('statistics') or {}; lf = sum(v['count'] for v in st.get('lifts', {}).get('byType', {}).values())
        d = st.get('runs', {}).get('byActivity', {}).get('downhill', {}).get('byDifficulty', {}); km = lambda *k: round(sum(d[x]['lengthInKm'] for x in k if x in d), 1)
        tot = km(*d)
        if tot < MIN_KM or not lf: continue
        A[p['id']] = dict(p=p, c=c, km=[km('novice', 'easy'), km('intermediate'), km('advanced', 'expert')], tot=tot, lf=lf, lo=st.get('minElevation'), hi=st.get('maxElevation'))
    print(len(A), 'Gebiete'); ids = frozenset(A); J = []
    for fn, k in (('runs', 'p'), ('lifts', 'l')):
        fn = f'{SRC}/{fn}.geojson'; n = os.path.getsize(fn); c = 48; J += [(fn, k, n * i // c, n * (i + 1) // c - 1, ids) for i in range(c)]
    N = defaultdict(lambda: {'p': [], 'l': [], 'k': []}); has = defaultdict(set); seen = defaultdict(set)
    with Pool() as pool:
        for o in pool.imap(job, J):
            for x in o:
                for i in x[0]:
                    key = json.dumps(x[1:])
                    if key in seen[i]: continue
                    seen[i].add(key)
                    if x[1] == 'p': N[i]['p'].append([x[2], x[3], x[4], x[5]]); has[i].add(x[7])
                    elif x[1] == 'l': N[i]['l'].append([x[2], x[3], x[4]])
                    else: N[i]['k'].append([x[2], x[3], x[4]])
    # Teilgebiete im größeren Gebiet aufgehen lassen, der Name bleibt über die Suche auffindbar
    # Kartenverbünde (Dolomiti Superski, Ski amadé) sind kein Skigebiet: Teile liegen weit auseinander und haben eigene Einträge
    for i in list(A):
        if i[:10] in OWN: continue
        kids = [k for k in A if k != i and has[k] and len(has[k] & has[i]) >= SAME * len(has[k]) and A[k]['tot'] < A[i]['tot']]
        t = together([x[-1] for x in N[i]['p'] + N[i]['l']])
        if len(kids) >= 2 and t < .75 or any(k[:10] in OWN for k in kids): print('Verbund:', A[i]['p']['name'], round(t, 2), len(kids)); del A[i]
    order = sorted(A, key=lambda i: (i[:10] not in OWN, -A[i]['tot'])); keep, alias = [], defaultdict(list)
    for i in order:
        big = next((k for k in keep if has[i] and len(has[i] & has[k]) >= SAME * len(has[i])), None)
        if big and i[:10] not in OWN: alias[big].append(clean(A[i]['p']['name']))
        else: keep.append(i)
    os.makedirs(OUT, exist_ok=True); rows = []; size = 0
    for i in keep:
        a, n = A[i], N[i]; p = a['p']; s = i[:10]
        if not n['p'] or not n['l']: continue
        xs, ys = [], []
        for ln in [x[-1] for x in n['p'] + n['l']]:
            y = x = 0
            for k in range(0, len(ln), 2): y += ln[k]; x += ln[k + 1]; ys.append(y / 1e5); xs.append(x / 1e5)
        pl = (p.get('places') or [{}])[0]; en = (pl.get('localized') or {}).get('en') or {}; reg = en.get('region') or ''
        rows.append([s, clean(p['name']), round(sum(ys) / len(ys), 4), round(sum(xs) / len(xs), 4), *a['km'], round(a['lo'] or 0), round(a['hi'] or 0), a['lf'], ', '.join(x for x in (RG.get(reg, reg), CC.get(pl.get('iso3166_1Alpha2'), '')) if x),
                     next((w for w in p.get('websites') or [] if w.startswith('http')), ''), len(n['k']), [round(v, 4) for v in (min(xs), min(ys), max(xs), max(ys))], sorted(set(alias[i]) - {clean(p['name'])})])
        t = json.dumps(n, ensure_ascii=False, separators=(',', ':')); size += len(t.encode()); open(f'{OUT}/{s}.json', 'w').write(t)
    assert len({r[0] for r in rows}) == len(rows), 'IDs doppelt'
    json.dump({'at': time.strftime('%Y-%m-%d', time.localtime(os.path.getmtime(SRC + '/runs.geojson'))), 'a': rows}, open(OUT + '/areas.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(rows), 'Gebiete geschrieben,', sum(map(len, alias.values())), 'Teilgebiete aufgegangen,', round(size / 1e6, 1), 'MB')
if __name__ == '__main__': main()

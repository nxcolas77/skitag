"""Baut je Skigebiet ein Wegenetz aus Pisten (bergab) und Liften (bergauf) -> net/<id>.json
und prüft, wie gut es zusammenhängt. Daten: OpenSkiMap/OpenStreetMap (ODbL).
Aufruf: python3 -I tools/build_net.py sub.json resorts.js net/ [bericht.txt] [huetten.json]
huetten.json: Overpass-Antwort mit Hütten/Restaurants (amenity, tourism=alpine_hut), wird an den nächsten Netzknoten gehängt.

Netz-Datei: n = Knoten [lat, lon, z], e = Kanten [von, nach, Sekunden, Art, Feature],
f = Features [Typ, Name, Nummer, Schwierigkeit, [Knoten der Linie]]. Art: 0 Piste, 1 Lift, 2 Übergang zu Fuß/Schieben,
3 Talfahrt mit Gondel/Seilbahn.
"""
import heapq, json, math, os, re, sys
from collections import defaultdict

R = 6371000
def dist(a, b):
    x = math.radians(b[0] - a[0]) * math.cos(math.radians((a[1] + b[1]) / 2)); y = math.radians(b[1] - a[1])
    return R * math.hypot(x, y)  # a, b = [lon, lat, ...]

LIFT_SPEED = {'gondola': 5, 'cable_car': 8, 'mixed_lift': 5, 'chair_lift': 4.5, 'drag_lift': 3, 't-bar': 3, 'j-bar': 3, 'platter': 3,
              'rope_tow': 2, 'magic_carpet': 0.8, 'funicular': 6, 'railway': 6}
RUN_SPEED = {'novice': 6, 'easy': 8, 'intermediate': 9, 'advanced': 8, 'expert': 6, 'freeride': 5, 'extreme': 4}
DIFF = {'novice': 'blau', 'easy': 'blau', 'intermediate': 'rot', 'advanced': 'schwarz', 'expert': 'schwarz', 'freeride': 'route', 'extreme': 'route'}
MERGE, LINK, LIFT_LINK = 12, 45, 70  # Meter: gleiche Stelle, Übergang Piste-Piste, Liftstation-Piste
WAIT = 120  # Sekunden Anstehen/Einsteigen je Lift
DOWN = {'gondola', 'cable_car', 'mixed_lift', 'funicular', 'railway'}  # mit diesen kann man auch ins Tal fahren
FOOT = 250  # Meter: weitester Fußweg von einer Liftstation zur nächsten Piste, wenn nichts näher liegt

def simplify(pts, eps=6):  # Douglas-Peucker in Metern, Endpunkte bleiben
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; L = dist(a, b) or 1e-9; best, k = 0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]; d = abs((dist(a, p) ** 2 - ((dist(a, p) ** 2 - dist(b, p) ** 2 + L * L) / (2 * L)) ** 2)) ** .5
        if d > best: best, k = d, i
    if best < eps: return [a, b]
    return simplify(pts[:k + 1], eps)[:-1] + simplify(pts[k:], eps)

def clean(nm):  # Südtirol: "Vierschach-Helm - Versciaco-Helmissimo, Vierschach-Helm, Versciaco-Helmissimo" -> deutscher Name
    if not nm or ', ' not in nm: return nm
    p = nm.split(', ')
    return p[1] if ' - ' in p[0] else p[0]
key = lambda nm: re.sub(r'[^a-zäöüß0-9]', '', nm.lower())

class Grid:
    def __init__(s, cell): s.c = cell / 111000; s.g = defaultdict(list)
    def key(s, p): return (int(p[0] / s.c * math.cos(math.radians(p[1]))), int(p[1] / s.c))
    def add(s, p, v): s.g[s.key(p)].append((p, v))
    def near(s, p, r):
        kx, ky = s.key(p)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for q, v in s.g.get((kx + dx, ky + dy), ()):
                    d = dist(p, q)
                    if d <= r: yield d, v

def build(area, runs, lifts):
    nodes, grid = [], Grid(LINK)
    def node(p):  # gleiche Stelle (MERGE m) = gleicher Knoten
        for d, v in sorted(grid.near(p, MERGE)): return v
        nodes.append([round(p[1], 5), round(p[0], 5), round(p[2]) if len(p) > 2 and p[2] is not None else None]); grid.add(p, len(nodes) - 1)
        return len(nodes) - 1
    feats, edges, line_nodes = [], [], []
    for f in runs:
        c = [p for p in f['geometry']['coordinates'] if len(p) > 2]
        if len(c) < 2: continue
        if c[0][2] < c[-1][2]: c = c[::-1]  # Pisten führen bergab
        c = simplify(c); pr = f['properties']; ids = [node(p) for p in c]
        both = pr.get('oneway') is False or 'connection' in (pr.get('uses') or []) and abs(c[0][2] - c[-1][2]) < 30
        sp = RUN_SPEED.get(pr.get('difficulty'), 7); fi = len(feats)
        feats.append(['p', clean(pr.get('name')), pr.get('ref'), DIFF.get(pr.get('difficulty'), ''), ids])
        for a, b, pa, pb in zip(ids, ids[1:], c, c[1:]):
            if a == b: continue
            t = round(dist(pa, pb) / sp) + 1
            edges.append([a, b, t, 0, fi])
            if both: edges.append([b, a, round(dist(pa, pb) / 2.5) + 1, 0, fi])
        line_nodes.append((fi, ids, c))
    lift_ends = []
    for f in lifts:
        c = [p for p in f['geometry']['coordinates'] if len(p) > 2]
        if len(c) < 2: continue
        if c[0][2] > c[-1][2]: c = c[::-1]
        pr = f['properties']; lo, hi = c[0], c[-1]; L = sum(dist(p, q) for p, q in zip(c, c[1:]))
        t = pr.get('duration') or L / LIFT_SPEED.get(pr.get('liftType'), 4)
        a, b = node(lo), node(hi); fi = len(feats)
        feats.append(['l', clean(pr.get('name')), pr.get('ref'), pr.get('liftType') or '', [a, b]])
        edges.append([a, b, round(t + WAIT), 1, fi]); lift_ends += [(a, lo), (b, hi)]
        if pr.get('liftType') in DOWN: edges.append([b, a, round(t + WAIT), 3, fi])
    # Übergänge: Pistenenden an andere Pisten anschließen, Liftstationen an Pisten
    owner = defaultdict(set)
    for fi, ids, c in line_nodes:
        for v in ids: owner[v].add(fi)
    pos = {}
    for fi, ids, c in line_nodes:
        for v, p in zip(ids, c): pos[v] = p
    vg = Grid(LIFT_LINK)
    for v, p in pos.items(): vg.add(p, v)
    def link(v, p, r, far=0):
        seen = set(); cand = sorted(vg.near(p, r))
        if not cand and far:  # Liftstation ohne Piste in der Nähe: kurzer Fußweg zum nächsten Pistenpunkt
            cand = sorted(d_w for d_w in near_far(p, far))[:1]
        for d, w in cand:
            if w == v or owner[w] & owner[v] and owner[v]: continue
            fs = frozenset(owner[w])
            if fs in seen: continue
            seen.add(fs); t = round(d / 1.5) + 5
            edges.append([v, w, t, 2, -1]); edges.append([w, v, t, 2, -1])
    for fi, ids, c in line_nodes:
        link(ids[0], c[0], LINK); link(ids[-1], c[-1], LINK)
    def near_far(p, r):
        for v, q in pos.items():
            d = dist(p, q)
            if d <= r: yield d, v
    for v, p in lift_ends: link(v, p, LIFT_LINK, FOOT)
    # Umsteigen zwischen Liften (Sektionen, Gipfelstationen): Stationen bis 150 m auseinander
    lg = Grid(150)
    for v, p in lift_ends: lg.add(p, v)
    for v, p in lift_ends:
        for d, w in lg.near(p, 150):
            if w != v: edges.append([v, w, round(d / 1.2) + 10, 2, -1])
    return nodes, edges, feats

def reach(n, edges, starts, rev=False):
    adj = defaultdict(list)
    for a, b, t, k, f in edges: (adj[b] if rev else adj[a]).append(a if rev else b)
    seen, st = set(starts), list(starts)
    while st:
        for w in adj[st.pop()]:
            if w not in seen: seen.add(w); st.append(w)
    return seen

# Runden je Lift: Pisten, die von der Bergstation (nur bergab/zu Fuß) wieder zur Talstation führen
SMALL = {'magic_carpet', 'rope_tow'}
def basins(n, e, F, P=()):
    fwd, rev = defaultdict(list), defaultdict(list)
    for a, b, t, k, f in e:
        if k in (0, 2): fwd[a].append(b); rev[b].append(a)
    def walk(start, adj):
        seen, st = {start}, [start]
        while st:
            for w in adj[st.pop()]:
                if w not in seen: seen.add(w); st.append(w)
        return seen
    out = []
    for i, f in enumerate(F):
        if f[0] != 'l' or f[3] in SMALL: continue
        top, bot = f[4][1], f[4][0]
        if (n[top][2] or 0) - (n[bot][2] or 0) < 60: continue  # Übungslifte
        A, B = walk(top, fwd), walk(bot, rev)
        runs = [j for j, g in enumerate(F) if g[0] == 'p' and g[4][0] in A and g[4][-1] in B]
        if runs: out.append([i, runs])
        for p in P:  # Snowpark liegt in der Runde dieses Lifts
            if p[2] in A and p[2] in B: p[4].append(i)
    return out

# Snowparks und Funslopes: Name, Art, nächster Netzknoten (höchstens 300 m), Höhe, Lifte
FUN = re.compile(r'fun ?slope|slope|zwerg|tierpark|höhle|rennstrecke|welt|land|family|familie|kids|kinder|snowtrail|trail|cross|speed|bären|schneewelt|zoo spring', re.I)
def parks(D, rid, n):
    by = {}
    for f in D['runs']:
        pr = f['properties']
        if 'snow_park' not in (pr.get('uses') or []) or rid not in {a['properties']['id'][:10] for a in pr.get('skiAreas') or []}: continue
        g = f['geometry']; c = g['coordinates'][0] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'LineString' else None
        if not c: continue
        nm = (pr.get('name') or '').strip(); by.setdefault(nm, []).extend(c)
    out = []
    for nm, c in by.items():
        if not nm and len(by) > 1: continue
        lon, lat = sum(p[0] for p in c) / len(c), sum(p[1] for p in c) / len(c)
        d, v = min((dist([lon, lat], [q[1], q[0]]), i) for i, q in enumerate(n))
        if d > 300: continue
        out.append([nm or 'Snowpark', 'fun' if FUN.search(nm) else 'park', v, round(n[v][2] or 0), []])
    return out

# Park ohne Lift in seiner Runde: nächste Bergstation darüber (höchstens 1,5 km)
def near_lift(n, F, P):
    for p in P:
        if p[4]: continue
        c = [(dist([n[f[4][1]][1], n[f[4][1]][0]], [n[p[2]][1], n[p[2]][0]]), i) for i, f in enumerate(F) if f[0] == 'l' and (n[f[4][1]][2] or 0) >= p[3] - 20]
        if c and min(c)[0] < 1500: p[4].append(min(c)[1])
    return P

def main(sub, resorts_js, out, report=None, huts=None):
    D = json.load(open(sub)); s = open(resorts_js).read(); RES = json.loads(s[s.index('['):s.rindex(']') + 1])
    os.makedirs(out, exist_ok=True); lines = []
    H = []
    if huts:
        for x in json.load(open(huts))['elements']:
            c = x.get('center') or x; nm = x['tags'].get('name')
            if nm and 'lat' in c: H.append((nm.strip(), [c['lon'], c['lat']]))
    def ids(f): return {a['properties']['id'][:10] if 'properties' in a else a.get('id', '')[:10] for a in f['properties'].get('skiAreas') or []}
    for r in RES:
        runs = [f for f in D['runs'] if f['geometry']['type'] == 'LineString' and r['id'] in ids(f) and f['properties'].get('status', 'operating') == 'operating'
                and set(f['properties'].get('uses') or []) & {'downhill', 'connection'}]
        lifts = [f for f in D['lifts'] if f['geometry']['type'] == 'LineString' and r['id'] in ids(f) and f['properties'].get('status', 'operating') == 'operating'
                 and f['properties'].get('liftType') not in ('zip_line', 'goods', 'station', 'canopy')]
        n, e, F = build(r, runs, lifts)
        PK = parks(D, r['id'], n)
        # Talstationen = Knoten der Lifte mit den Namen aus resorts.js
        car = [F[i][4][0] for i in range(len(F)) if F[i][0] == 'l' and F[i][1] in {a['n'] for a in r['access']}]
        tops = [f[4][1] for f in F if f[0] == 'l']; bottoms = [f[4][0] for f in F if f[0] == 'l']
        home = reach(len(n), e, car, rev=True)  # von hier kommt man zum Auto
        go = reach(len(n), e, car)               # dorthin kommt man vom Auto
        ok_home = sum(t in home for t in tops) / max(1, len(tops)); ok_go = sum(b in go for b in bottoms) / max(1, len(bottoms))
        bad = sorted({F[i][1] or '?' for i in range(len(F)) if F[i][0] == 'l' and (F[i][4][1] not in home or F[i][4][0] not in go)})
        # Hütten am Berg: höchstens 150 m vom Netz, nicht im Tal
        lo = [min(p[0] for p in n), min(p[1] for p in n), max(p[0] for p in n), max(p[1] for p in n)]
        hg = Grid(150)
        for i, p in enumerate(n): hg.add([p[1], p[0]], i)
        hut, seen = [], set()
        for nm, p in H:
            if not (lo[0] <= p[1] <= lo[2] and lo[1] <= p[0] <= lo[3]) or key(nm) in seen: continue
            c = sorted(hg.near(p, 150))
            if not c or c[0][1] not in home: continue
            v = c[0][1]; z = n[v][2] or 0
            # Am Berg statt im Dorf: in 800 m Umkreis liegt das Netz mindestens 40 m tiefer
            low = min((q[2] or z) for q in n if abs(q[0] - n[v][0]) < .0072 and abs(q[1] - n[v][1]) < .0105)
            if z - low >= 40: hut.append([nm, v]); seen.add(key(nm))
        json.dump({'id': r['id'], 'n': n, 'e': e, 'f': F, 'car': car, 'h': sorted(hut), 'lt': [i for i, f in enumerate(F) if f[0] == 'l' and f[4][1] in home], 'b': basins(n, e, F, PK), 'pk': near_lift(n, F, PK), 'q': [round(ok_home, 2), round(ok_go, 2)]},
                  open(os.path.join(out, r['id'] + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
        lines.append(f"{r['name'][:30]:30} Lifte {len(tops):3} Pisten {sum(f[0]=='p' for f in F):4} Talst. {len(car)}/{len(r['access'])} "
                     f"zurück zum Auto {ok_home:4.0%} erreichbar {ok_go:4.0%} Hütten {len(hut):3} | {os.path.getsize(os.path.join(out, r['id'] + '.json'))//1024} kB | Lücken: {', '.join(bad[:8])}")
        print(lines[-1], flush=True)
    if report: open(report, 'w').write('\n'.join(lines) + '\n')

if __name__ == '__main__': main(*sys.argv[1:])

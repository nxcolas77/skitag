"""Ergänzt Snowparks und Funslopes, die in OpenStreetMap fehlen oder dort nur als normale Piste stehen.
Quellen: Seiten der Skigebiete bzw. Tourismusverbände, Stand 24.12.2026. Nach build_net.py, build_alps.py und build_data.py laufen lassen.
Aufruf: python3 -I tools/extra_parks.py   (im Projektordner, mehrfach aufrufbar)
Eintrag: Name, Art, (Art der Linie, Name, Nummer, Anteil der Strecke), Lift, ungefähr?"""
import json, re

X = {
    '4d065e674f': [('Golden Roofpark', 'park', ('p', 'Golden Roof Funpark', '5', .5), 'Karleiten', 0)],  # axamer-lizum.at: direkt am Karleiten-Lift
    '3b83b24cb8': [('Snowpark Ehrwalder Alm', 'park', ('p', 'Klämmli', '3', .4), 'Klämmli', 0),  # zugspitzarena.com: entlang der Klämmli-Piste
                   ('Familypark Ehrwalder Alm', 'fun', ('l', 'Issentalkopf', None, .25), 'Issentalkopf', 1),  # unterhalb der Bahn Issentalkopf
                   ('Funslope Ehrwalder Alm', 'fun', ('l', 'Ehrwalder Almbahn', '11', 1), 'Ehrwalder Almbahn', 1)],  # nahe der Bergstation
    'd5a7de3062': [('Funpark Plattensteig', 'fun', ('p', 'Plattensteig', '3', .4), 'Plattensteiglift', 0)],  # zugspitzarena.com
    '9e8a091097': [('Funslope Zugspitze', 'fun', ('p', 'Wetterwandeck West', '7', .5), 'Wetterwandeckbahn', 0)],  # Pistenplan zugspitze.de: neben Piste 7
    '3768b8c925': [('Cross-Slope Sonnleiten', 'fun', ('l', 'Sonnleiten', None, 1), 'Sonnleiten', 1), ('Cross-Slope Kameriot', 'fun', ('l', 'Kameriot', None, 1), 'Kameriot', 1),
                   ('Kids Ski Cross Untertal', 'fun', ('l', 'Untertal', None, 1), 'Untertal', 1)],  # dreizinnen.com, Pisten 38b, 39a, 21b
}
# Nur für den Text beim Skigebiet (Lage nicht genau bekannt)
TEXT = {'3768b8c925': ['Family Funslopes an Rotwand und Helm']}
LEVEL = {'4d065e674f': 1, '3b83b24cb8': 1}  # zählt für die Vorliebe Snowpark

def near(N, lat, lon):
    return min(range(len(N['n'])), key=lambda i: (N['n'][i][0] - lat) ** 2 + ((N['n'][i][1] - lon) * .68) ** 2)

def main():
    s = open('resorts.js').read(); a, b = s.index('['), s.rindex(']') + 1; RES = json.loads(s[a:b])
    ar = json.load(open('alps/areas.json'))
    for rid, L in X.items():
        N = json.load(open(f'net/{rid}.json')); A = json.load(open(f'alps/{rid}.json')); names = {x[0] for x in L}
        N['pk'] = [p for p in N['pk'] if p[0] not in names]; A['k'] = [k for k in (A.get('k') or []) if k[0] not in names]
        for name, kind, (t, fn, ref, u), lift, rough in L:
            f = next(f for f in N['f'] if f[0] == t and f[1] == fn and (ref is None or str(f[2]) == ref) and (t == 'l' or len(f[4]) > 3))
            li = next(i for i, g in enumerate(N['f']) if g[0] == 'l' and (g[1] or '').startswith(lift))
            if t == 'l': p, q = N['n'][f[4][0]], N['n'][f[4][-1]]; v = near(N, p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u)
            else: v = f[4][round((len(f[4]) - 1) * u)]
            la, lo, z = N['n'][v]; N['pk'].append([name, kind, v, round(z), [li]] + ([1] if rough else [])); A['k'].append([name, round(la, 5), round(lo, 5)])
            print(rid, name, v, la, lo, z, N['f'][li][1])
        json.dump(N, open(f'net/{rid}.json', 'w'), ensure_ascii=False, separators=(',', ':')); json.dump(A, open(f'alps/{rid}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
        r = next(r for r in RES if r['id'] == rid); r['parks'] = [x[0] for x in L] + TEXT.get(rid, []); r['park'] = LEVEL.get(rid, r['park'])
        for q in ar['a']:
            if q[0] == rid: q[12] = len(L)
    json.dump(ar, open('alps/areas.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    open('resorts.js', 'w').write(s[:a] + json.dumps(RES, ensure_ascii=False, indent=1) + s[b:])

if __name__ == '__main__': main()

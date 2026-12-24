"""Erzeugt parks.js aus dem Snowpark-Verzeichnis der World Snowboard Federation (WSF), nur Alpenraum.
Aufruf: python3 -I tools/build_parks.py alps.json resorts.js parks.js
alps.json: gefilterte Einträge aus https://www.worldsnowboardfederation.org/wp-json/wp/v2/snowpark (Feld acf)."""
import html, json, math, re, sys

NOT_ALPS = ('north-rhine', 'lower-saxony', 'mecklenburg', 'grand-est', 'hauts-de-france', 'pyrenees', 'pyrenee', 'baden-wurttemberg', 'styria-slovenia')
COUNTRY = {'austria': 'AT', 'germany': 'DE', 'switzerland': 'CH', 'italy': 'IT', 'france': 'FR', 'slovenia': 'SI'}
# Bekannte Parks, die im Verzeichnis fehlen; Lage aus OpenStreetMap, Ausstattung ohne Zahlen
EXTRA = [
    dict(name='NITRO Snowpark Leogang', resort_name='Leogang (Skicircus Saalbach)', lat=47.4059, lon=12.7111, z=1760, c='AT', lines='Easy Park, Kicker Line, Pro Line', q=78,
         web='https://www.saalfelden-leogang.com/nitro-snowpark-en'),
    dict(name='Snowpark Fiss', resort_name='Serfaus-Fiss-Ladis', lat=47.0835, lon=10.5921, z=2200, c='AT', lines=None, q=62, web='https://www.serfaus-fiss-ladis.at'),
    dict(name='Crystal Ground Funpark', resort_name='Fellhorn/Kanzelwand (Oberstdorf)', lat=47.3557, lon=10.1875, z=1110, c='DE', lines=None, q=58, web='https://www.ok-bergbahnen.com'),
    dict(name='Golden Roofpark', resort_name='Axamer Lizum', lat=47.1899, lon=11.2841, z=2080, c='AT', lines='Kicker, Rails und Boxen für alle Stufen', q=66, n=19,
         web='https://www.axamer-lizum.at/winter/freestyle'),  # Zahl laut Skigebiet
]
PIPE = [(r'superpipe', 'Superpipe'), (r'minipipe|fun ?pipe', 'Minipipe'), (r'halfpipe', 'Halfpipe')]

MONTH = dict(January='Januar', February='Februar', March='März', April='April', May='Mai', June='Juni', July='Juli', August='August', September='September',
             October='Oktober', November='November', December='Dezember', Early='Anfang', Mid='Mitte', Late='Ende', to='bis', Summer='Sommer', Spring='Frühjahr', Autumn='Herbst', mid='Mitte', early='Anfang', late='Ende')
def season(s):
    s = re.sub(r'[A-Za-z]+', lambda m: MONTH.get(m.group(0), m.group(0)), s or '').replace('&', 'und').replace('-', ' ')
    return re.sub(r'\s+', ' ', s).strip()

def dist(a, b):
    k = math.cos(math.radians(a[0]))
    return 111.2 * math.hypot(a[0] - b[0], (a[1] - b[1]) * k)

def elev(s):
    n = [int(x) for x in re.findall(r'\d{3,4}', s or '')]
    return round(sum(n) / len(n)) if n else None

def main(src, resorts_js, out):
    L = json.load(open(src)); s = open(resorts_js).read(); RES = json.loads(s[s.index('['):s.rindex(']') + 1])
    P = []
    for o in L:
        loc = ' '.join(o['loc'])
        if any(x in loc for x in NOT_ALPS) or not o.get('latitude') or 'Training Facility' in o['resort_name']: continue  # Trainingshalle, kein Skigebiet
        name = html.unescape(o['name']).strip()
        tmpl = (o['total_obstacles'] == 45 and o['jump_count'] == 15 and o['jib_count'] == 30) or (o['total_obstacles'] == 26 and o['jump_count'] == 8) or not elev(o['elevation_masl'])
        pipe = next((v for k, v in PIPE if re.search(k, o.get('pipe_type') or '', re.I)), None) if o.get('has_pipe') else None
        P.append(dict(name=name, resort=html.unescape(o['resort_name']), c=next((v for k, v in COUNTRY.items() if k in o['loc']), ''),
                      lat=o['latitude'], lon=o['longitude'], z=elev(o['elevation_masl']),
                      n=o['total_obstacles'] or None, kick=o['jump_count'] or None, jib=o['jib_count'] or None, pipe=pipe,
                      stars=o['overall_wspl_stars'], lv=[o['rating_beginner'], o['rating_intermediate'], o['rating_advanced'], o['rating_pro_xl']],
                      lift=bool(o['has_park_lift']), shape=bool(o['daily_shape']), night=bool(o['has_nightpark']), season=season(o['season_window']),
                      web=o.get('website_url') or '', insta=(o.get('instagram_handle') or '').lstrip('@'), src=o['slug'], rough=bool(tmpl), ok=bool(o['wsf_verified'])))
    for e in EXTRA:
        P.append(dict(name=e['name'], resort=e['resort_name'], c=e['c'], lat=e['lat'], lon=e['lon'], z=e['z'], n=e.get('n'), kick=None, jib=None, pipe=None, stars=None,
                      lv=None, lift=False, shape=False, night=False, season='', web=e['web'], insta='', src='', rough=True, ok=False, lines=e['lines'], q=e['q']))
    # Zum Skigebiet in der App: Bergpunkt höchstens 12 km entfernt
    for p in P:
        best = min(((dist([p['lat'], p['lon']], [r['mt']['lat'], r['mt']['lon']]), r['id']) for r in RES), default=(99, None))
        p['rid'] = best[1] if best[0] < 8 else None
        p['id'] = re.sub(r'[^a-z0-9]+', '-', p['name'].lower()).strip('-')[:40]
    P.sort(key=lambda p: p['name'])
    with open(out, 'w') as f:
        f.write('// Automatisch erzeugt (tools/build_parks.py). Parkdaten: World Snowboard Federation, Snowpark Directory\n')
        f.write('// (worldsnowboardfederation.org), Stand Dezember 2026; vier Ergänzungen (OpenStreetMap, Skigebiete). rough: Angaben wirken geschätzt.\n')
        f.write('export const PARKS = ' + json.dumps(P, ensure_ascii=False, indent=0) + ';\n')
    print(len(P), 'Parks,', sum(1 for p in P if p['rid']), 'mit Skigebiet in der App,', sum(p['rough'] for p in P), 'grob')

if __name__ == '__main__': main(*sys.argv[1:])

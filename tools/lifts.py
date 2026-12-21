"""Liest offene Lifte/Pisten und Schneehöhen von den Websites der Skigebiete -> lifts.json
Nur Seiten, deren robots.txt das erlaubt, wenige Male am Tag. Fehler eines Gebiets betreffen nur dieses Gebiet."""
import html, json, os, re, shutil, signal, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor

N = r'(\d+(?:[.,]\d+)?)'
def num(x): x = float(x.replace(',', '.')); return int(x) if x == int(x) else x
def pair(t, pat):
    m = re.search(pat, t); assert m, 'nicht gefunden: ' + pat[:40]
    return [num(m[1]), num(m[2])]
def one(t, pat): m = re.search(pat, t); return num(m[1]) if m else None
def count(t, a='geöffnet', z='geschlossen'):
    o, c = len(re.findall(a, t, re.I)), len(re.findall(z, t, re.I)); assert o + c, 'keine Statusliste'; return [o, o + c]
def between(t, a, b): i = t.index(a) + len(a); return t[i:t.index(b, i)]
def snow(berg=None, tal=None): return {'berg': berg, 'tal': tal}

def hochzillertal(s, t): return dict(lifts=pair(t, r'(\d+)/(\d+) Lifte'), slopes=pair(t, r'(\d+)/(\d+) Pisten'), note='nur Hochzillertal, ohne Hochfügen')
def mayrhofen(s, t): return dict(lifts=pair(t, r'Mayrhofner Bergbahnen (\d+)/(\d+) Anlagen'), note='Lifte und Pisten zusammen')
def arena(s, t): return dict(lifts=pair(t, r'BAHNEN & LIFTE (\d+) / (\d+)'), km=pair(t, N + r' / ' + N + r' Pisten ?kilometer'), snow=snow(one(t, r'PISTENINFO (\d+) cm')))
def oetztal(s, t):
    m = re.search(r'(\d+)-(\d+) cm Schneebericht', t)
    return dict(lifts=pair(t, r'(\d+) von (\d+) Lifte'), km=pair(t, N + ' von ' + N + 'km Pisten'), snow=snow(int(m[2]), int(m[1])) if m else None)
def arlberg(s, t): return dict(lifts=pair(t, r'Lift facilities (\d+)/(\d+)'), km=pair(t, r'Ski runs (\d+)/(\d+) km'), snow=snow(one(t, r'Snow (\d+) cm on the mountain')))
def axamer(s, t): return dict(lifts=count(between(t, 'LIFT ÜBERSICHT', 'PISTEN ÜBERSICHT')), slopes=pair(t, r'Pisten offen (\d+)/(\d+)'), snow=snow(one(t, r'Schneehöhe Berg (\d+)'), one(t, r'Schneehöhe Tal (\d+)')), note='nur Axamer Lizum, ohne Muttereralm')
def dreizinnen(s, t): return dict(lifts=pair(t, r'Lifte (\d+)/(\d+) geöffnet'))
def kuehtai(s, t): return dict(slopes=count(t, r'\boffen Nr\.', r'\bgeschlossen Nr\.'))
def stubai(s, t): m = re.search(r'(\d+) ?/ ?(\d+) (\d+) ?/ ?(\d+) Karte', t); return dict(slopes=[int(m[1]), int(m[2])], lifts=[int(m[3]), int(m[4])], snow=snow(one(t, r'°C (\d+) cm')))
def sfl(s, t): m = re.search(r'°C (\d+)/(\d+) (\d+) cm', t); return dict(lifts=[int(m[1]), int(m[2])], snow=snow(int(m[3])))
def saalbach(s, t): return dict(lifts=[one(t, r'(\d+) Lifte offen'), None], slopes=[one(t, r'(\d+) +Pisten offen'), None])
def schladming(s, t): return dict(lifts=pair(t, r'(\d+) / (\d+) Geöffnete Lifte'), slopes=pair(t, r'(\d+) / (\d+) Geöffnete Pisten'))
def zugspitze(s, t): return dict(lifts=pair(t, r'Zugspitze Lifte & Bahnen (\d+) von (\d+)'), slopes=pair(t, r'Zugspitze Lifte & Bahnen.*?Pisten (\d+) von (\d+)'), snow=snow(one(t, r'Schneehöhe Berg (\d+)'), one(t, r'Schneehöhe Tal (\d+)')))
def garmisch(s, t): return dict(lifts=pair(t, r'Garmisch-Classic Lifte & Bahnen (\d+) von (\d+)'), slopes=pair(t, r'Garmisch-Classic Lifte & Bahnen.*?Pisten (\d+) von (\d+)'))
def lermoos(s, t):
    a = between(s, 'colspan="3">Lermoos', '</table>'); g = lambda h: one(t, r'Schneehöhe ' + h + r'm \(cm\) (\d+)')
    return dict(lifts=count(a, r'title="offen"', r'title="[^"]*geschlossen"'), snow=snow(g('2000'), g('1000')))
# Diese zwei Seiten füllen den Stand erst im Browser ein und werden mit Chrome geöffnet (siehe render)
def kitz(s, t):
    o, c = len(re.findall(r'iconOpen icon-ski-open', s)), len(re.findall(r'iconClosed icon-ski-close', s)); assert o + c > 30, f'Liste unvollständig {o}+{c}'
    return dict(lifts=[o, o + c])
# Die Websites von Hintertux und Ehrwald sperren Server-Abrufe: das wird respektiert. Stattdessen die offiziellen
# Übersichten der Regionen: Hintertux nur als ganze Gletscherwelt (zillertal.at), Ehrwald einzeln (Zugspitz Arena).
def ehrwald(s, t):
    a = between(s, '<h4>Ehrwalder Almbahn</h4>', '<h4>'); return dict(lifts=count(a, r'icons/open\.png', r'icons/closed\.png'))
def hintertux(s, t): return dict(lifts=pair(t, r'Gletscherwelt Zillertal 3000 (\d+)/(\d+) Anlagen'), note='Lifte und Pisten zusammen, ganze Ski- und Gletscherwelt Zillertal 3000')
# Liste mit Geöffnet/Geschlossen je Anlage, bis 'Zuletzt aktualisiert'
def statuslist(s, t):
    a = ' '.join(re.findall(r'(?:Status Lift Betriebszeiten Länge Höhendifferenz|Status Anlage Länge)(.*?)Zuletzt aktualisiert', t)); assert a, 'Liste fehlt'
    return dict(lifts=count(a, r'\bGeöffnet\b', r'\bGeschlossen\b'))
def ok(*names):
    def f(s, t):
        L = [0, 0]; km = 0
        for n in names:
            m = re.search(re.escape(n) + r' (?:geöffnet|geschlossen) Lifte in Betrieb (\d+) Geöffnete Pisten ' + N + ' km', t); assert m, n
            km += num(m[2]); c = count(between(t[m.end():], 'Lifte:', 'Pisten:')); L = [L[0] + c[0], L[1] + c[1]]
        return dict(lifts=L, km=[km, None])
    return f

OK = 'https://www.ok-bergbahnen.com/info-service/anlagen-pistenstatus/'; ZG = 'https://zugspitze.de/anlagen'
SRC = {
 '1eeb56a801': ('https://www.kitzski.at/de/aktuelle-info/kitzski-liftstatus.html', kitz),
 '37ee9c6ba5': ('https://www.skiwelt.at/de/liftstatus.html', kitz),
 'fd2502303c': ('https://www.zillertal.at/lifte', hintertux),
 '99cef648d8': ('https://www.hochzillertal.com/skiregion/schneebericht', hochzillertal),
 '0e7ba1fd10': ('https://www.zillertal.at/lifte', mayrhofen),
 'bbbfaa2781': ('https://www.zillertalarena.com/winter/', arena),
 '180faeea32': ('https://www.saalbach.com/de/live-info/lifte-und-pisten', saalbach),
 '78e5f98d85': ('https://www.soelden.com/de', oetztal),
 'f94a892361': ('https://www.gurgl.com/de', oetztal),
 '99f28adeac': ('https://www.stubaier-gletscher.com/stubai-live/', stubai),
 'a12bb085d8': ('https://www.kuehtai.info/winter/pistenplan/', kuehtai),
 '4d065e674f': ('https://www.axamer-lizum.at/winter/skigebiet', axamer),
 '0eb3f50550': ('https://www.skiarlberg.at/en/live-info/ski-runs', arlberg),
 'e587928ea7': ('https://www.serfaus-fiss-ladis.at/de/winterurlaub/skigebietsstatus-und-pistenplan', sfl),
 '3b83b24cb8': ('https://sdds4.intermaps.com/zugspitzarena/snowreport_zugspitzarena.aspx?lang=de', ehrwald),
 'd5a7de3062': ('https://www.bergbahnen-langes.at/winter/anlagen-pisten/', lermoos),
 '9e8a091097': (ZG, zugspitze), 'fa473fa12a': (ZG, garmisch),
 '8a5063e324': (OK, ok('Fellhorn', 'Kanzelwand')), 'a4ab6152ad': (OK, ok('Nebelhorn')),
 '1fd29b0215': ('https://www.schladming-dachstein.at/de/aktivitaeten/skifahren', schladming),
 '337c8cd2d6': ('https://www.steinplatte.tirol/de/liftstatus.html', statuslist),
 'd98cdd6d5e': ('https://www.alpenbahnen-spitzingsee.de/de/liftstatus.html', statuslist),
 '3768b8c925': ('https://www.dreizinnen.com/de/die-bergbahnen/info-service/betriebszeiten-aufstiegsanlagen', dreizinnen),
}
RENDER = {SRC[i][0] for i in ('1eeb56a801', '37ee9c6ba5')}
def render(u):
    c = shutil.which('google-chrome') or shutil.which('chromium'); assert c, 'Chrome fehlt'
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        with open(d + '/dom.html', 'wb') as f:
            p = subprocess.Popen([c, '--headless=new', '--disable-gpu', '--no-first-run', '--lang=de', '--user-data-dir=' + d + '/p', '--virtual-time-budget=15000', '--dump-dom', u],
                                 stdout=f, stderr=subprocess.DEVNULL, start_new_session=True)
            try: p.wait(25)
            finally:  # auch Chrome-Kindprozesse beenden, sonst hängt der Abruf
                try: os.killpg(p.pid, signal.SIGKILL)
                except ProcessLookupError: pass
        return open(d + '/dom.html', encoding='utf-8', errors='replace').read()
def fetch(u):
    if u in RENDER: return text(render(u))
    r = subprocess.run(['curl', '-sSfL', '-m', '20', '-A', 'Mozilla/5.0 (compatible; skitag/1.0)', '-H', 'Accept-Language: de', '--compressed', u], capture_output=True)
    if r.returncode: raise OSError(r.stderr.decode()[:100])  # -m begrenzt die Gesamtdauer, auch bei tröpfelnden Seiten
    s = r.stdout.decode('utf-8', 'replace')
    return text(s)
def text(s):
    t = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?s)<(script|style).*?</\1>', ' ', s)))
    return s, re.sub(r'\s+', ' ', t)
def sane(d):
    for k in ('lifts', 'slopes', 'km'):
        v = d.get(k)
        if v: assert v[0] is not None and 0 <= v[0] <= 400 and (v[1] is None or v[0] <= v[1]), f'{k} unplausibel {v}'
    for v in (d.get('snow') or {}).values(): assert v is None or 0 <= v <= 900, 'Schnee unplausibel'
    return {k: v for k, v in d.items() if v}

def main(out):
    old = {}
    if os.path.exists(out): old = json.load(open(out))
    now = int(time.time() * 1000)
    urls = sorted({u for u, _ in SRC.values()})
    def safe(u):
        for n in (1, 2):  # ein zweiter Versuch gegen kurze Aussetzer
            try:
                r = fetch(u); assert len(r[1]) > 200, 'leere Seite'
                return u, r, None
            except Exception as e: err = e; time.sleep(3 if n == 1 else 0)
        return u, None, err
    with ThreadPoolExecutor(6) as p: pages = {u: (r, e) for u, r, e in p.map(safe, [u for u in urls if u not in RENDER])}
    for u in sorted(RENDER): _, r, e = safe(u); pages[u] = (r, e)  # Chrome nacheinander, parallel kamen leere Seiten
    res, bad = {}, 0
    for i, (u, f) in SRC.items():
        page, err = pages[u]
        try:
            if err: raise err
            res[i] = {**sane(f(*page)), 'at': now, 'url': u}; print('ok ', i, f.__name__, {k: v for k, v in res[i].items() if k not in ('at', 'url')})
        except Exception as e:
            bad += 1; print('ERR', i, u, repr(e)[:120], '|', page[1][:200] if page else '')
            if i in old: res[i] = old[i]  # alter Stand bleibt mit altem Zeitstempel, App blendet ihn nach 36 Std. aus
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    print(len(SRC) - bad, 'von', len(SRC))
    if bad == len(SRC): sys.exit(1)
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else 'lifts.json')

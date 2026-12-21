"""Erzeugt resorts.js aus OpenSkiMap-Auszug + EAWS-Lawinenregionen.
Aufruf: python3 -I tools/build_data.py sub.json eaws.json ratings.json resorts.js"""
import json,math,sys
D=json.load(open(sys.argv[1]));E=json.load(open(sys.argv[2]))['features'];RT=json.load(open(sys.argv[3]))['maxDangerRatings']
# id: (Name, Region, Website, Park-Stufe 0-2, Park-Namen, Talstationen(Name laut OSM))
C={
'99cef648d8':('Hochzillertal – Hochfügen','Zillertal','https://www.hochzillertal.com/skiregion/schneebericht',1,['Hochzillertal I','8er Jet']),
'0e7ba1fd10':('Mayrhofen – Penken & Ahorn','Zillertal','https://www.mayrhofner-bergbahnen.com/',2,['Penkenbahn','Horbergbahn','Ahornbahn','Finkenberger Almbahn I']),
'fd2502303c':('Hintertuxer Gletscher','Zillertal','https://www.hintertuxergletscher.at',2,['Gletscherbus 1']),
'bbbfaa2781':('Zillertal Arena','Zillertal','https://www.zillertalarena.com/',1,['Rosenalmbahn 1','Karspitzbahn I','Isskogelbahn']),
'1eeb56a801':('KitzSki – Kitzbühel','Kitzbüheler Alpen','https://www.kitzski.at/',2,['Hahnenkammbahn','Fleckalmbahn','Hornbahn I']),
'37ee9c6ba5':('SkiWelt Wilder Kaiser','Kitzbüheler Alpen','https://www.skiwelt.at/',1,['Salvenbahn I','Salvistabahn','4EUB Brandstadl','Hexenwasserbahn','SkiWeltbahn']),
'337c8cd2d6':('Steinplatte – Winklmoosalm','Waidring / Reit im Winkl','https://www.steinplatte.tirol/',2,['Gondelbahn Steinplatte','Gondelbahn Seegatterl']),
'180faeea32':('Saalbach Hinterglemm Leogang Fieberbrunn','Pinzgau','https://www.saalbach.com/',2,['Steinbergbahn I','Streuböden I','Schönleitenbahn I','Schattberg X-Press I']),
'78e5f98d85':('Sölden','Ötztal','https://www.soelden.com/',2,['Giggijochbahn','Gaislachkoglbahn I']),
'f94a892361':('Obergurgl – Hochgurgl','Ötztal','https://www.obergurgl.com/',1,['Hochgurglbahn I','Festkoglbahn']),
'99f28adeac':('Stubaier Gletscher','Stubaital','https://www.stubaier-gletscher.com/',2,['Eisgratbahn 1']),
'a12bb085d8':('Kühtai','Sellrain','https://www.kuehtai.info/',2,['KaiserBahn']),
'4d065e674f':('Axamer Lizum – Muttereralm','Innsbruck','https://www.axamer-lizum.at/',0,['Hoadlbahn','Muttereralmbahn','Nockspitzbahn']),
'0eb3f50550':('Ski Arlberg – St. Anton & Lech','Arlberg','https://www.skiarlberg.at/',2,['Nassereinbahn','Galzigbahn','Albonabahn I']),
'e587928ea7':('Serfaus – Fiss – Ladis','Oberes Inntal','https://www.serfaus-fiss-ladis.at/de/winter',2,['Sonnenbahn Ladis-Fiss','Schönjochbahn I','Komperdellbahn']),
'3b83b24cb8':('Ehrwalder Alm','Zugspitz Arena','https://www.almbahn.at/',0,['Ehrwalder Almbahn']),
'd5a7de3062':('Lermoos Grubigstein','Zugspitz Arena','https://www.bergbahnen-langes.at/',0,['Grubigsteinbahn']),
'9e8a091097':('Zugspitze','Garmisch','https://zugspitze.de/de/winter/skigebiet/zugspitze',0,['Seilbahn Zugspitze','Tiroler Zugspitzbahn']),
'fa473fa12a':('Garmisch-Classic','Garmisch','https://zugspitze.de/',0,['Hausbergbahn','Kreuzeckbahn']),
'd98cdd6d5e':('Spitzingsee','Schliersee','https://www.alpenbahnen-spitzingsee.de/',0,['Stümpflingbahn','Suttenbahn']),
'8a5063e324':('Fellhorn – Kanzelwand','Oberstdorf','https://www.ok-bergbahnen.com/',1,['Fellhornbahn I','Kanzelwandbahn']),
'a4ab6152ad':('Nebelhorn','Oberstdorf','https://www.ok-bergbahnen.com/',1,['Nebelhornbahn Sektion I']),
'1fd29b0215':('Schladming-Dachstein','Steiermark','https://www.schladming-dachstein.at/',2,['Planaibahn I','Silver Jet','Hauser Kaiblingbahn']),
'3768b8c925':('Drei Zinnen','Südtirol','https://www.dreizinnen.com/de',0,['Vierschach-Helm','Helmjet Sexten']),
}
BASE={'9e8a091097':2000}
HINT={'0eb3f50550':(10.22,47.135),'3768b8c925':(12.38,46.72)}  # Wetterpunkt nahe St. Anton bzw. Helm
def km(c):return sum(math.hypot((a[0]-b[0])*math.cos(math.radians(a[1]))*111.32,(a[1]-b[1])*111.32) for a,b in zip(c,c[1:]))
def inring(x,y,r):
    o=False;j=r[-1]
    for i in r:
        if (i[1]>y)!=(j[1]>y) and x<(j[0]-i[0])*(y-i[1])/(j[1]-i[1])+i[0]:o=not o
        j=i
    return o
def region(x,y):
    for f in E:
        g=f['geometry'];P=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
        i=f['properties']['id']
        if i in RT and any(inring(x,y,p[0]) for p in P):return i
out=[]
for a in D['areas']:
    i=a['properties']['id'];s=i[:10]
    if s not in C:continue
    name,reg,web,park,bases=C[s]
    mem=lambda f:any((q['properties']['id'] if 'properties' in q else q.get('id'))==i for q in f['properties']['skiAreas'])
    L=[f for f in D['lifts'] if mem(f) and f['geometry']['type']=='LineString' and f['properties']['name'] and 'rojekt' not in f['properties']['name'] and 'project' not in f['properties']['name']]
    acc=[]
    for b in bases:
        m=[f for f in L if b in f['properties']['name']]
        m=[f for f in m if f['properties']['name']==b] or m
        assert m,(name,b)
        c=min((e for f in m for e in(f['geometry']['coordinates'][0],f['geometry']['coordinates'][-1])),key=lambda e:e[2])
        acc.append({'n':b,'lat':round(c[1],4),'lon':round(c[0],4),'z':round(c[2])})
    st=a['properties']['statistics'];top=round(st['maxElevation']);bot=BASE.get(s,min(x['z'] for x in acc))
    tgt=bot+.75*(top-bot)
    h=HINT.get(s);L2=[f for f in L if not h or math.hypot(f['geometry']['coordinates'][0][0]-h[0],f['geometry']['coordinates'][0][1]-h[1])<.05]
    m=min((max((f['geometry']['coordinates'][0],f['geometry']['coordinates'][-1]),key=lambda e:e[2]) for f in L2),key=lambda e:abs(e[2]-tgt))
    d=st['runs']['byActivity']['downhill']['byDifficulty'];g=lambda *k:round(sum(d[x]['lengthInKm'] for x in k if x in d))
    R={};P=set()
    for f in D['runs']:
        if not mem(f):continue
        p=f['properties'];n=(p['name'] or '').strip()
        if 'snow_park' in p['uses'] and any(w in n.lower() for w in('park','zoo','carvin','circus','boarderclub')) and 'tier' not in n.lower() and 'zwerg' not in n.lower():P.add(n)
        if f['geometry']['type']=='LineString' and 'downhill' in p['uses'] and n and not any(w in n for w in('Skiweg','Aufstieg')) and p['difficulty'] in('novice','easy','intermediate','advanced','expert'):
            c=f['geometry']['coordinates'];z=[x[2] for x in c if len(x)>2];l=km(c)
            n=n.split(', ')[-1] if not n.isdigit() else 'Piste '+n
            if l>R.get(n,{'km':0})['km']:R[n]={'n':n,'km':round(l,1),'hm':round(max(z)-min(z)) if z else 0,'d':p['difficulty']}
    rl=region(m[0],m[1])
    out.append({'id':s,'name':name,'region':reg,'web':web,'top':top,'bottom':bot,'mt':{'lat':round(m[1],4),'lon':round(m[0],4),'z':round(tgt)},'access':acc,
      'km':{'blau':g('novice','easy'),'rot':g('intermediate'),'schwarz':g('advanced','expert')},'park':park,'parks':sorted(P),
      'runs':sorted(R.values(),key=lambda r:-r['km'])[:4],'av':rl})
    print(name,'|',bot,round(tgt),top,'|',rl,RT.get(rl),'|',sorted(P),'|',[r['n'] for r in out[-1]['runs']])
order=list(C);out.sort(key=lambda r:order.index(r['id']))
open(sys.argv[4],'w').write('// Automatisch erzeugt (tools/build_data.py). Pistendaten © OpenStreetMap-Mitwirkende / OpenSkiMap, ODbL\nexport const RESORTS = '+json.dumps(out,ensure_ascii=False,indent=1)+';\n')
print(len(out))

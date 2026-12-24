"""Abends und nachts: nur Schneehöhen übernehmen, denn Lifte melden dann "geschlossen"."""
import json, sys
alt, neu = (json.load(open(p)) for p in sys.argv[1:3])
for i, x in neu.items():
    if x.get('snow') and i in alt: alt[i]['snow'] = x['snow']
json.dump(alt, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print('Schnee für', sum(1 for x in alt.values() if x.get('snow')), 'Gebiete')

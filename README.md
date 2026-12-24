# Skitag
Web-App: Datum und Vorliebe wählen, bestes Skigebiet erhalten.

Start lokal: `python3 -m http.server 8741` in diesem Ordner, dann http://localhost:8741

- `app.js` Oberfläche, `score.js` Punkteformel, `api.js` Datenabruf, `resorts.js` 24 Skigebiete (erzeugt), `night.js` Nachtskifahren, `hours.js` Liftzeiten je Gebiet
- `net/` Pisten- und Liftnetz je Gebiet (erzeugt mit `tools/build_net.py`, danach `tools/extra_parks.py` für fehlende Snowparks), `route.js` Navi im Skigebiet, von jedem Ort zu jedem Ort, `status.js` ordnet den Liftstatus der Skigebiete den Liften und Pisten der Karte zu, `tips.js` empfohlene Runden und Snowparks
- `parks.js` Snowparks im Alpenraum (erzeugt mit `tools/build_parks.py` aus dem Snowpark Directory der World Snowboard Federation), `parkview.js` Rangliste der Parks nach Ausstattung, Wetter am Park und Fahrzeit
- `alps/` alle rund 725 Skigebiete der Alpen für die Karte (erzeugt mit `tools/build_alps.py` aus OpenSkiData), `alps.js` Laden, Suche und Wetter dazu
- `mapview.js` Karte (MapLibre in `vendor/`, eigener Stil), `explore.js` Karten-Tab, Blick ins Skigebiet und Gebietsseite, `sun.js` Sonnenhänge aus Sonnenstand und Gelände, `cams.js` Webcam-Links
- `profil.js` Profil mit Bild, Name, Saison, Freunden und Rangliste (nur auf dem Gerät, Austausch per Code `BSF1.`)
- `rounds.js` Fenster zu einer empfohlenen Runde: 3D-Karte, Steilheit, Kurven, Höhenprofil, Flug über die Piste
- `goski.js` Go Skiing (Testversion), `track.js` Auswertung eines Skitags; Aufzeichnungen bleiben auf dem Gerät
- `tools/build_data.py` erzeugt `resorts.js` aus OpenSkiMap- und EAWS-Daten
- Quellen: Open-Meteo (frei nur nicht-kommerziell), avalanche.report/EAWS, OpenStreetMap/OpenSkiMap (ODbL), OSRM-Demoserver (nur für kleine Nutzerzahl), OpenFreeMap (Grundkarte), Mapterhorn (Gelände), MapLibre GL JS (BSD-3)

- `tools/lifts.py` liest offene Lifte und Schneehöhen (GitHub Actions, mehrmals täglich) nach `lifts.json`

Fehlt noch: Liftstand für Hintertux allein (bisher nur ganze Gletscherwelt), Öffnungszeiten, Ticketpreise, Pistenplan-Download, Parktipps, Benachrichtigungen, Routenplaner, KI-Text.

## Mitteilungen
- `push.yml` schickt morgens gegen 7 Uhr (Winterzeit) über `tools/send.py` nur ein Wecksignal. `sw.js` rechnet die Empfehlung mit `core.js` auf dem Gerät aus. Gemerkter Skitag und Startort verlassen das Gerät nicht.
- GitHub-Secrets: `VAPID_PRIVATE` (gehört zu `KEY` in `push.js`), `PUSH_SUBS` (Codes aus der App, durch Leerzeichen getrennt).
- Probe: Workflow "Morgenmitteilung" von Hand starten. `tools/test_send.py` prüft den Versand ohne echtes Gerät.
- GitHub schaltet geplante Abläufe nach 60 Tagen ohne Projektänderung ab.

## Design und Tagesplan
- Farben: `--c1` Haupt, `--c2` Zweit, `--c3` Akzent in `style.css` und `COLORS` in `app.js`; in der App unter Anfahrt zum Ausprobieren änderbar (bleibt auf dem Gerät).
- Schrift Anton (SIL Open Font License 1.1), gekürzt als `anton.ttf`; Logo und Icons erzeugt `tools/icon.py` (braucht fontTools). Entwürfe in `entwurf/`, werden nicht veröffentlicht.
- `plan.js`: Talstation mit Ort (von Hand gepflegt), Losfahrzeit (Liftstart 8:30, 40 Min. Vorlauf, Verkehr als Faustregel für Wochenende und bayerische Ferien), Outfit aus gefühlter Temperatur, Wind, Sonne und Schnee.


## Ticketpreise

`tickets.js` enthält die Tageskarte (Kasse, Hauptsaison) für Erwachsene, Jugend und Kind je Gebiet, dazu welche Saisonkarten gelten (Snow Card Tirol, Freizeitticket Tirol, Zillertaler Superskipass). Die Preise sind einmal pro Saison von den offiziellen Seiten der Skigebiete übernommen, mit Link und Datum (`CHECKED`). In den Einstellungen lässt sich die eigene Saisonkarte wählen, dann steht im Tagesplan „Inklusive“.

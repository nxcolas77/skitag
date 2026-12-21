# Skitag
Web-App: Datum und Vorliebe wählen, bestes Skigebiet erhalten.

Start lokal: `python3 -m http.server 8741` in diesem Ordner, dann http://localhost:8741

- `app.js` Oberfläche, `score.js` Punkteformel, `api.js` Datenabruf, `resorts.js` 22 Skigebiete (erzeugt)
- `tools/build_data.py` erzeugt `resorts.js` aus OpenSkiMap- und EAWS-Daten
- Quellen: Open-Meteo (frei nur nicht-kommerziell), avalanche.report/EAWS, OpenStreetMap/OpenSkiMap (ODbL), OSRM-Demoserver (nur für kleine Nutzerzahl)

- `tools/lifts.py` liest offene Lifte und Schneehöhen (GitHub Actions, mehrmals täglich) nach `lifts.json`

Fehlt noch: Liftstand für Hintertux allein (bisher nur ganze Gletscherwelt), Öffnungszeiten, Ticketpreise, Pistenplan-Download, Parktipps, Benachrichtigungen, Routenplaner, KI-Text.

## Mitteilungen
- `push.yml` schickt morgens gegen 7 Uhr (Winterzeit) über `tools/send.py` nur ein Wecksignal. `sw.js` rechnet die Empfehlung mit `core.js` auf dem Gerät aus. Gemerkter Skitag und Startort verlassen das Gerät nicht.
- GitHub-Secrets: `VAPID_PRIVATE` (gehört zu `KEY` in `push.js`), `PUSH_SUBS` (Codes aus der App, durch Leerzeichen getrennt).
- Probe: Workflow "Morgenmitteilung" von Hand starten. `tools/test_send.py` prüft den Versand ohne echtes Gerät.
- GitHub schaltet geplante Abläufe nach 60 Tagen ohne Projektänderung ab.

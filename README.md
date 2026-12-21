# Skitag
Web-App: Datum und Vorliebe wählen, bestes Skigebiet erhalten.

Start lokal: `python3 -m http.server 8741` in diesem Ordner, dann http://localhost:8741

- `app.js` Oberfläche, `score.js` Punkteformel, `api.js` Datenabruf, `resorts.js` 22 Skigebiete (erzeugt)
- `tools/build_data.py` erzeugt `resorts.js` aus OpenSkiMap- und EAWS-Daten
- Quellen: Open-Meteo (frei nur nicht-kommerziell), avalanche.report/EAWS, OpenStreetMap/OpenSkiMap (ODbL), OSRM-Demoserver (nur für kleine Nutzerzahl)

- `tools/lifts.py` liest offene Lifte und Schneehöhen (GitHub Actions, mehrmals täglich) nach `lifts.json`

Fehlt noch: Liftstand für Hintertux allein (bisher nur ganze Gletscherwelt), Öffnungszeiten, Ticketpreise, Pistenplan-Download, Parktipps, Benachrichtigungen, Routenplaner, KI-Text.

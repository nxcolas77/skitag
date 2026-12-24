// Karte von Better Ski: eigener Winterstil über freien Daten (OpenFreeMap, Mapterhorn, OpenSkiData)
import { loadArea, DIFF } from './alps.js';
import { DEM, terrain, shade, splitRuns, at } from './sun.js';

let lib, tries = 0; const load = () => lib ??= (async () => {
  if (!document.querySelector('link[href*=maplibre]')) await new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/maplibre-gl.css'; l.onload = ok; l.onerror = () => { l.remove(); no(new Error('Kartenstil')); }; document.head.append(l); });
  // Safari merkt sich einen fehlgeschlagenen Import bis zum Neustart, darum beim nächsten Versuch eine andere Adresse
  // Das Rechenprogramm der Karte selbst laden und als Blob starten: Holt es der Browser, während der Hintergrunddienst (sw.js) startet oder wechselt, scheitert es in Safari und die Karte bleibt leer
  const code = fetch('vendor/maplibre-gl-worker.mjs').then(r => { if (!r.ok) throw new Error('Kartenprogramm ' + r.status); return r.text(); });
  const [M, src] = await Promise.all([import('./vendor/maplibre-gl.mjs' + (tries ? '?n=' + tries : '')), code]);
  M.setWorkerUrl(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); return M;
})().catch(e => { lib = null; tries++; throw e; });
export const forget = () => { if (lib) { lib = null; tries++; } document.querySelectorAll('link[href*=maplibre]').forEach(l => l.sheet || l.remove()); }; // hängenden Ladeversuch verwerfen

const FONT = ['Noto Sans Regular'], BOLD = ['Noto Sans Bold'], NAME = ['coalesce', ['get', 'name:de'], ['get', 'name']];
const COL = ['match', ['get', 'd'], 'b', '#2d7dd2', 'r', '#d63a3a', 's', '#1b1b1b', 'x', '#e08a1e', '#7b8794'];
const zoom = (...a) => ['interpolate', ['linear'], ['zoom'], ...a], empty = { type: 'FeatureCollection', features: [] };
const dem = { type: 'raster-dem', tiles: [DEM], encoding: 'terrarium', tileSize: 512, maxzoom: 12 };
const style = () => ({
  version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    base: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, dem, dem3d: { ...dem, attribution: '<a href="https://mapterhorn.com/attribution" target="_blank">© Mapterhorn</a>' },
    runs: { type: 'geojson', data: empty, attribution: '<a href="https://openskimap.org" target="_blank">OpenSkiMap</a>' }, areas: { type: 'geojson', data: empty }, sunruns: { type: 'geojson', data: empty }, way: { type: 'geojson', data: empty }, me: { type: 'geojson', data: empty },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#f3f8fb' } },
    { id: 'wood', type: 'fill', source: 'base', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#bfd5cf', 'fill-opacity': zoom(6, .35, 11, .6) } },
    { id: 'ice', type: 'fill', source: 'base', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': '#e1f3ff' } },
    { id: 'hill', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': zoom(5, .35, 9, .6, 13, .45), 'hillshade-shadow-color': '#2b5876', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#8fb4c9' } },
    { id: 'water', type: 'fill', source: 'base', 'source-layer': 'water', paint: { 'fill-color': '#8fc1dd' } },
    { id: 'roads', type: 'line', source: 'base', 'source-layer': 'transportation', minzoom: 7, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]], paint: { 'line-color': '#ffffff', 'line-width': zoom(7, .8, 13, 4), 'line-opacity': .9 } },
    { id: 'border', type: 'line', source: 'base', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': '#092F46', 'line-opacity': .45, 'line-width': 1.2, 'line-dasharray': [3, 2] } },
    { id: 'case', type: 'line', source: 'runs', filter: ['==', ['get', 'k'], 'p'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': zoom(9, 1.6, 13, 6, 15, 9), 'line-opacity': .85 } },
    { id: 'pistes', type: 'line', source: 'runs', filter: ['==', ['get', 'k'], 'p'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': COL, 'line-width': zoom(9, .9, 13, 3.2, 15, 5.5) } },
    { id: 'sunruns', type: 'line', source: 'sunruns', layout: { 'line-join': 'round', 'line-cap': 'round', visibility: 'none' }, paint: { 'line-color': ['match', ['get', 's'], 1, '#ff9d00', '#22406b'], 'line-width': zoom(9, 1.4, 13, 4.2, 15, 7) } },
    { id: 'lifts', type: 'line', source: 'runs', filter: ['==', ['get', 'k'], 'l'], paint: { 'line-color': '#092F46', 'line-width': zoom(9, .5, 13, 1.6, 15, 2.4), 'line-dasharray': [4, 1.5] } },
    { id: 'waycase', type: 'line', source: 'way', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['match', ['get', 'k'], 9, 5, 11] } },
    { id: 'way', type: 'line', source: 'way', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['match', ['get', 'k'], 1, '#092F46', 3, '#092F46', 2, '#7b8794', 9, '#FF3838', COL], 'line-width': ['match', ['get', 'k'], 9, 3, 7] } },
    { id: 'wayarrow', type: 'symbol', source: 'way', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!=', ['get', 'k'], 9]], layout: { 'symbol-placement': 'line', 'symbol-spacing': 55, 'icon-image': 'arrow', 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
    { id: 'wayends', type: 'circle', source: 'way', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 9, 'circle-color': ['match', ['get', 'e'], 'a', '#1fae5a', '#ff3838'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } },
    { id: 'peaks', type: 'symbol', source: 'base', 'source-layer': 'mountain_peak', minzoom: 10.5, filter: ['<=', ['get', 'rank'], 3], layout: { 'text-field': ['concat', '▲ ', NAME, '\n', ['to-string', ['get', 'ele']], ' m'], 'text-font': FONT, 'text-size': 11 }, paint: { 'text-color': '#3c5668', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 } },
    { id: 'towns', type: 'symbol', source: 'base', 'source-layer': 'place', filter: ['match', ['get', 'class'], ['city', 'town', 'village'], true, false], layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': ['match', ['get', 'class'], 'city', 14, 'town', 12.5, 11.5], 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': '#33505f', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 } },
    { id: 'runlabel', type: 'symbol', source: 'runs', minzoom: 12.6, filter: ['all', ['==', ['get', 'k'], 'p'], ['!=', ['get', 'ref'], '']], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'ref'], 'text-font': BOLD, 'text-size': 11.5, 'symbol-spacing': 260 }, paint: { 'text-color': COL, 'text-halo-color': '#ffffff', 'text-halo-width': 2 } },
    { id: 'liftlabel', type: 'symbol', source: 'runs', minzoom: 13.2, filter: ['all', ['==', ['get', 'k'], 'l'], ['!=', ['get', 'n'], '']], layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'n'], 'text-font': FONT, 'text-size': 11, 'text-offset': [0, .9] }, paint: { 'text-color': '#092F46', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 } },
    { id: 'parks', type: 'symbol', source: 'runs', minzoom: 10.5, filter: ['==', ['get', 'k'], 'k'], layout: { 'icon-image': 'park', 'icon-allow-overlap': true, 'text-field': ['step', ['zoom'], '', 12.5, ['get', 'n']], 'text-font': BOLD, 'text-size': 11.5, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#8a1fb5', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 } },
    { id: 'areas', type: 'symbol', source: 'areas', layout: { 'icon-image': ['get', 'icon'], 'icon-size': zoom(5, .62, 8, .9, 11, 1), 'icon-allow-overlap': false, 'icon-padding': 1, 'symbol-sort-key': ['get', 'sort'], 'text-field': ['step', ['zoom'], '', 8.2, ['get', 'n']], 'text-font': BOLD, 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 1.35], 'text-optional': true, 'text-max-width': 9 }, paint: { 'text-color': '#092F46', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8, 'icon-opacity': zoom(12, 1, 13.5, .25), 'text-opacity': zoom(12, 1, 13, 0) } },
    { id: 'me-ring', type: 'circle', source: 'me', paint: { 'circle-radius': 17, 'circle-color': '#1e88ff', 'circle-opacity': .22 } },
    { id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': 8, 'circle-color': '#1e88ff', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } },
  ],
});
// Zeichen selbst gemalt: Berg mit Skispur (alle Gebiete), Punktzahl (Gebiete mit Empfehlung), Park, Pfeil
function paint(size, f) { const r = 2, c = document.createElement('canvas'); c.width = c.height = size * r; const g = c.getContext('2d'); g.scale(r, r); f(g, size); return [g.getImageData(0, 0, size * r, size * r), { pixelRatio: r }]; }
const disc = (g, s, fill, rim = '#fff') => { g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = rim; g.stroke(); };
const mountain = size => paint(size, (g, s) => { disc(g, s, '#092F46'); const u = s / 28; g.fillStyle = '#D6F2FF'; g.beginPath(); g.moveTo(6 * u, 19 * u); g.lineTo(13 * u, 8 * u); g.lineTo(17 * u, 14 * u); g.lineTo(19 * u, 11.5 * u); g.lineTo(23 * u, 19 * u); g.fill(); g.strokeStyle = '#FF3838'; g.lineWidth = 1.8 * u; g.beginPath(); g.moveTo(13 * u, 9.5 * u); g.quadraticCurveTo(9.5 * u, 13 * u, 13.5 * u, 15 * u); g.quadraticCurveTo(16.5 * u, 17 * u, 13 * u, 19.5 * u); g.stroke(); });
const badge = n => paint(36, (g, s) => { disc(g, s, n == null ? '#092F46' : n >= 65 ? '#1d7f5a' : n >= 45 ? '#b87400' : '#5c7385'); g.fillStyle = '#fff'; g.font = '700 14px -apple-system,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n ?? '–', s / 2, s / 2 + .5); });

const geo = (type, coordinates, properties) => ({ type: 'Feature', geometry: { type, coordinates }, properties });
const feats = F => [...F.runs.map(r => geo('LineString', r.c, { k: 'p', d: r.d, n: r.name, ref: r.ref })), ...F.lifts.map(l => geo('LineString', l.c, { k: 'l', n: l.name })), ...F.parks.map(p => geo('Point', [p.lon, p.lat], { k: 'k', n: p.name }))];
export const bounds = b => [[b[0], b[1]], [b[2], b[3]]];

// el: Kasten. o: { box | center+zoom, embed: in einer Seite eingebettet (zwei Finger), pitch, bearing }
export async function createMap(el, o = {}) {
  const M = await load(); if (!el.isConnected || o.off?.()) return null;
  const map = new M.Map({ container: el, style: style(), attributionControl: { compact: true }, cooperativeGestures: !!o.embed, pixelRatio: Math.min(devicePixelRatio || 1, 2), maxPitch: 75, minZoom: 4.5, maxZoom: 16.5, dragRotate: true, fadeDuration: 150,
    maxBounds: [[1, 41.5], [21, 50.5]], pitch: o.pitch || 0, bearing: o.bearing || 0, ...(o.box ? { bounds: bounds(o.box), fitBoundsOptions: { padding: 22, pitch: o.pitch || 0, bearing: o.bearing || 0 } } : { center: o.center || [10.9, 46.9], zoom: o.zoom || 6.1 }),
    locale: { 'CooperativeGesturesHandler.MobileHelpText': 'Mit zwei Fingern bewegst du die Karte', 'CooperativeGesturesHandler.MacHelpText': '⌘ halten und scrollen zum Zoomen', 'CooperativeGesturesHandler.WindowsHelpText': 'Strg halten und scrollen zum Zoomen', 'NavigationControl.ResetBearing': 'Karte drehen und kippen', 'NavigationControl.ZoomIn': 'Näher', 'NavigationControl.ZoomOut': 'Weiter weg', 'AttributionControl.ToggleAttribution': 'Quellen' } });
  map.addControl(new M.NavigationControl({ visualizePitch: true }), 'top-right');
  map.on('error', e => console.warn('Karte:', e.error?.message));
  o.made?.(map);
  await new Promise(ok => map.once('style.load', ok));
  map.setTerrain({ source: 'dem3d', exaggeration: 1.15 });
  map.setSky?.({ 'sky-color': '#8fc1e8', 'horizon-color': '#eaf5fc', 'fog-color': '#eaf5fc', 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .85 });
  for (const n of [24, 28, 32]) map.addImage('m' + n, ...mountain(n));
  map.addImage('park', ...paint(22, (g, s) => { disc(g, s, '#8a1fb5'); g.fillStyle = '#fff'; g.font = '800 12px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', s / 2, s / 2 + .5); }));
  map.addImage('arrow', ...paint(12, (g, s) => { g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(4, 2.5); g.lineTo(8, 6); g.lineTo(4, 9.5); g.stroke(); }));
  // Quellen kurz zeigen, dann einklappen (das i bleibt), sonst verdecken sie die kleine Karte
  setTimeout(() => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 5000);
  return map;
}
export const alive = m => m && !m._removed;

// Alle Gebiete als Zeichen; score(id) liefert die Punkte für Gebiete mit Empfehlung
export function setAreas(map, A, score) {
  const F = A.map(a => { const s = a.own ? score(a.id) : undefined; let icon = a.tot >= 60 ? 'm32' : a.tot >= 15 ? 'm28' : 'm24'; if (a.own) { icon = 's' + (s ?? 'x'); if (!map.hasImage(icon)) map.addImage(icon, ...badge(s ?? null)); }
    return geo('Point', [a.lon, a.lat], { id: a.id, n: a.name, icon, sort: (a.own ? -1e4 : 0) - a.tot }); });
  map.getSource('areas').setData({ type: 'FeatureCollection', features: F });
}
// Pisten der sichtbaren Gebiete nachladen, sobald man nah genug dran ist
export function liveRuns(map, A) {
  let shown = '';
  const run = async () => {
    if (map.getZoom() < 9) return;
    const b = map.getBounds(), c = map.getCenter(), L = A.filter(a => a.box[0] < b.getEast() && a.box[2] > b.getWest() && a.box[1] < b.getNorth() && a.box[3] > b.getSouth())
      .sort((x, y) => Math.hypot(x.lon - c.lng, x.lat - c.lat) - Math.hypot(y.lon - c.lng, y.lat - c.lat)).slice(0, 30), key = L.map(a => a.id).sort().join();
    if (key === shown) return; shown = key;
    const F = (await Promise.all(L.map(a => loadArea(a.id).catch(() => null)))).filter(Boolean);
    if (shown === key && alive(map)) map.getSource('runs').setData({ type: 'FeatureCollection', features: F.flatMap(feats) });
  };
  map.on('moveend', run); run();
}
export const showRuns = (map, F) => map.getSource('runs').setData({ type: 'FeatureCollection', features: feats(F) });

// Sonnenansicht: Schattenbild plus Pisten in Sonne/Schatten. Liefert Anteil und Pistenliste für den Text.
export async function sunLayer(map, box, F) {
  const pad = .012, B = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad], T = await terrain(B); if (!alive(map)) return null;
  const canvas = document.createElement('canvas');
  return {
    show(date, min) {
      const t = at(date, min); shade(T, t, canvas); const s = map.getSource('sun');
      if (s) s.updateImage({ image: canvas, coordinates: T.corners });
      else { map.addSource('sun', { type: 'image', url: canvas.toDataURL(), coordinates: T.corners }); map.addLayer({ id: 'sun', type: 'raster', source: 'sun', paint: { 'raster-fade-duration': 0, 'raster-opacity': .8 } }, 'roads'); }
      const r = splitRuns(T, t, F.runs); map.getSource('sunruns').setData({ type: 'FeatureCollection', features: r.lines.map(l => geo('LineString', l.c, { s: l.s })) });
      for (const [id, v] of [['sun', 1], ['sunruns', 1], ['pistes', 0]]) map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none');
      return r;
    },
    hide() { for (const [id, v] of [['sun', 0], ['sunruns', 0], ['pistes', 1]]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); },
  };
}
// Route im Skigebiet: steps = [{ k, d, c: [[lon, lat]] }]
// extra: nur mitgezeichnet (z. B. der Lift). face: Blick auf den Hang von unten, wie auf einem Pistenplan
export function showWay(map, steps, { extra = [], face = false } = {}) {
  map.getSource('way').setData({ type: 'FeatureCollection', features: [...[...extra, ...steps].filter(s => s.c.length > 1).map(s => geo('LineString', s.c, { k: s.k, d: s.d })), geo('Point', steps[0].c[0], { e: 'a' }), geo('Point', steps.at(-1).c.at(-1), { e: 'b' })] });
  for (const id of ['pistes', 'case']) map.setPaintProperty(id, 'line-opacity', .35);
  const Q = steps.flatMap(s => s.c), a = Q[0], b = Q.at(-1), P = [...Q, ...extra.flatMap(s => s.c)], xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  // Blick bergab bzw. in Laufrichtung, damit links und rechts stimmen
  const bearing = Math.atan2((b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI + (face ? 180 : 0);
  map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 46, pitch: 55, bearing, maxZoom: 15, duration: 900 });
}
export const showMe = (map, p) => map.getSource('me').setData(p ? geo('Point', p, {}) : empty);
export { DIFF };

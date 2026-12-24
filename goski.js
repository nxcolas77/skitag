// Go Skiing (Testversion): Skitag aufzeichnen und eigenes Profil. Alles bleibt auf dem Gerät (IndexedDB).
import { dbGet, dbSet, dbDel } from './db.js';
import { analyse, season } from './track.js';
import { loadAreas, loadArea } from './alps.js';
import { loadNet, route as findRoute } from './route.js';
import { circuits } from './tips.js';
import { terrain, sunAt } from './sun.js';
import { openMap, closeMaps } from './explore.js';
import { showWay, showRuns } from './mapview.js';
import { fmt } from './core.js';
import { iso, addDays } from './api.js';

const $ = (s, r = document) => r.querySelector(s), de = x => x.toLocaleString('de-DE'), dur = ms => { const m = Math.max(0, Math.floor(ms / 6e4)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Std.`; };
let X, rec = null, tick, lock, watch, msg = ''; export const setup = c => { X = c; };

const days = async () => (await dbGet('days').catch(() => null)) || [];
export const active = () => !!rec;
// Nach einem Neustart der App läuft die Aufzeichnung weiter
export async function resume() { const r = await dbGet('trk').catch(() => null); if (r && Date.now() - (r.P.at(-1)?.t || r.at) < 12 * 3600e3) { rec = r; listen(); } }
async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; } }
document.addEventListener('visibilitychange', () => { if (rec && !document.hidden) wake(); else if (rec && document.hidden) dbSet('trk', rec).catch(() => {}); });
function listen() {
  wake(); let saved = 0;
  watch = navigator.geolocation?.watchPosition(p => {
    if (!rec) return; const c = p.coords, l = rec.P.at(-1), t = Date.now(); msg = ''; if (l && t - l.t < 2500) return;
    rec.P.push({ t, lat: +c.latitude.toFixed(6), lon: +c.longitude.toFixed(6), z: c.altitude == null ? null : Math.round(c.altitude * 10) / 10, acc: Math.round(c.accuracy) });
    if (t - saved > 15e3) { saved = t; dbSet('trk', rec).catch(() => {}); }
  }, e => { msg = e.code === 1 ? 'Standort ist nicht erlaubt. Das änderst du unter Einstellungen, Datenschutz, Ortungsdienste.' : 'Noch kein GPS-Signal.'; live(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  clearInterval(tick); tick = setInterval(live, 5000);
}
function live() {
  const el = $('#golive'); if (!el || !rec) return; const a = analyse(rec.P) || { km: 0, hm: 0, runs: 0, top: 0 };
  el.innerHTML = facts([['Unterwegs seit', dur(Date.now() - rec.at)], ['Abfahrt', de(a.km) + ' km'], ['Höhenmeter bergab', de(a.hm)], ['Abfahrten', a.runs]]) + (msg ? `<p class="hint">${msg}</p>` : '');
}
const facts = L => `<div class="facts">${L.map(([k, v, x]) => `<div><small>${k}</small><b class="num">${v}</b>${x ? `<small>${X.esc(x)}</small>` : ''}</div>`).join('')}</div>`;
// In welchem Skigebiet liegt der Punkt? Kleinstes passendes Gebiet gewinnt.
async function areaAt(lat, lon) { const A = await loadAreas(), p = .01; return A.filter(a => lon > a.box[0] - p && lon < a.box[2] + p && lat > a.box[1] - p && lat < a.box[3] + p).sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]))[0] || null; }

// Auswerten mit Pistennamen und Sonne (Gelände mal Prognose)
async function finish(P, date, areaHint) {
  const mid = P[P.length >> 1], A = await loadAreas().catch(() => null), a = (areaHint && A?.by[areaHint]) || (mid && await areaAt(mid.lat, mid.lon).catch(() => null)); let nameAt, sun;
  if (a) {
    const [F, T] = await Promise.all([loadArea(a.id).catch(() => null), terrain(a.box).catch(() => null)]);
    if (F) nameAt = (lat, lon) => { let best = '', d = 60; for (const r of F.runs) if (r.name) for (let i = 1; i < r.c.length; i++) { const k = Math.cos(lat * Math.PI / 180), [ax, ay] = r.c[i - 1], [bx, by] = r.c[i], dx = (bx - ax) * k, dy = by - ay, px = (lon - ax) * k, py = lat - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1))), m = Math.hypot(px - t * dx, py - t * dy) * 111195; if (m < d) { d = m; best = r.name; } } return best; };
    if (T) { const H = X.W().by[a.id]?.[date]?.hours, cache = new Map(); sun = (t, lat, lon) => { const q = Math.floor(t / 6e5); if (!cache.has(q)) cache.set(q, sunAt(T, q * 6e5 + 3e5)); const h = H?.find(x => x[0] === new Date(t).getHours() + 1); return cache.get(q)(lat, lon) > .02 ? (h ? h[3] / 60 : H ? 0 : 1) : 0; }; }
  }
  const r = analyse(P, { sun, nameAt }); return r && { ...r, date, area: a?.id || '', name: a?.name || 'Unbekanntes Gebiet' };
}
// Beispieltag: fährt am Computer echte Pisten am Spitzingsee ab und nutzt dieselbe Auswertung
export async function demoTrack(date, id = 'd98cdd6d5e') {
  const N = await loadNet(id), L = circuits(N).filter(c => c.vert > 150 && c.allRuns.length).sort((a, b) => b.vert - a.vert).slice(0, 4), P = []; let t = new Date(date + 'T09:30').getTime();
  const go = (a, b, v) => { const d = Math.max(1, Math.hypot((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 111195), n = Math.max(1, Math.round(d / v / 4)); for (let i = 1; i <= n; i++) { t += d / v / n * 1000; P.push({ t, lat: a[0] + (b[0] - a[0]) * i / n, lon: a[1] + (b[1] - a[1]) * i / n, z: a[2] + (b[2] - a[2]) * i / n, acc: 8 }); } };
  for (let lap = 0; lap < 14; lap++) { const c = L[lap % L.length], [bot, top] = N.f[c.li][4], w = findRoute(N, top, [bot]); if (!w) continue; t += 240e3; go(N.n[bot], N.n[top], 4.5); t += 60e3; for (const s of w.all) for (let i = 1; i < s.nodes.length; i++) go(N.n[s.nodes[i - 1]], N.n[s.nodes[i]], s.k === 0 ? 9 + lap % 5 : 2.5); if (lap === 6) t += 45 * 60e3; }
  return P;
}
function badges(d) { return [d.sunH >= 3 && '☀️ Sonnenanbeter', d.hm >= 5000 && '🏔 Höhenmeter-Jäger', d.steep?.deg >= 27 && '🧗 Steilhang-Fan', d.runs >= 15 && '🔁 Rundendreher', new Date(d.from).getHours() < 9 && '🌅 Erster Lift'].filter(Boolean); }
function dayCard(d, demo) {
  const b = badges(d);
  return `<div class="hero"><div class="top"><div><small>${demo ? 'Beispiel, zählt nicht für dein Profil' : fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}</small><h2>${X.esc(d.name)}</h2><small>${dur(d.to - d.from)} unterwegs, ${d.lifts} Liftfahrten</small></div><div class="score num">${de(d.km)}<small>km Abfahrt</small></div></div>${b.length ? `<p class="why">${b.join(' · ')}</p>` : ''}</div>
    <div style="height:10px"></div>${facts([['Höhenmeter bergab', de(d.hm)], ['Abfahrten', d.runs, `längste ${de(d.longest)} km`], ['In der Sonne', d.sunH == null ? '–' : de(d.sunH) + ' Std.', 'Hang und Prognose'], ['Steilstes Stück', d.steep ? d.steep.deg + '°' : '–', d.steep ? `${d.steep.pct} %${d.steep.name ? ', ' + d.steep.name : ''}` : ''], ['Schnellste 10 Sekunden', d.top + ' km/h'], ['Höchster Punkt', de(d.hi) + ' m', d.fav ? 'am liebsten: ' + d.fav : '']])}
    <div class="mapbox" id="daymap" style="margin-top:10px"></div>`;
}
async function dayMap(d) { const el = $('#daymap'); if (!el) return; try { const F = d.area ? await loadArea(d.area) : null, xs = d.line.map(p => p[0]), ys = d.line.map(p => p[1]); if (!el.isConnected) return; const m = await openMap(el, { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], embed: true, pitch: 50 }); if (!m) return; if (F) showRuns(m, F); showWay(m, [{ k: 9, d: '', c: d.line }]); } catch { if (el.isConnected) el.hidden = true; } }

export async function goTab(root, show) {
  closeMaps(); const D = await days(), t = iso(new Date()), w = X.watch(), today = w && t >= w.date && t <= addDays(w.date, w.days - 1) ? w.last : null, s = season(D); if (!root.isConnected || root.hidden) return;
  const start = rec ? `<div class="hero"><small>Aufzeichnung läuft</small><h2>${X.esc(rec.name || 'Dein Skitag')}</h2><p class="but">Lass die App offen. Bei gesperrtem Bildschirm macht das iPhone eine Pause.</p></div><div style="height:10px"></div><div id="golive"></div><div class="btns"><button class="btn p" data-go="stop">Skitag beenden</button></div>`
    : `<div class="hero"><small>${today ? 'Heute ist dein gemerkter Skitag' : 'Bereit?'}</small><h2>${today ? X.esc(today.name) : 'Go Skiing'}</h2><p class="but" id="gowhere">${today ? 'Laut deiner Empfehlung. Am Berg prüft die App das mit deinem Standort.' : 'Die App erkennt am Standort, in welchem Skigebiet du bist.'}</p></div><div class="btns"><button class="btn p" data-go="start">Los geht’s</button><button class="btn" data-go="demo">Beispieltag ansehen</button></div>`;
  root.innerHTML = `<header><h1>${X.LOGO}</h1><span class="tagt">Testversion</span></header>${start}<div id="goday">${show ? dayCard(show, show.demo) : ''}</div>
    <h3>Deine Saison</h3>${D.length ? facts([['Skitage', s.days], ['Abfahrt', de(s.km) + ' km'], ['Höhenmeter bergab', de(s.hm)], ['Skigebiete', s.areas], ['In der Sonne', de(s.sunH) + ' Std.'], ['Steilstes Stück', s.steep?.steep ? s.steep.steep.deg + '°' : '–', s.steep?.name], ['Schnellste 10 Sekunden', (s.fast?.top || 0) + ' km/h', s.fast?.name], ['Abfahrten', s.runs]]) : '<div class="card">Noch kein Skitag aufgezeichnet. Dein erster landet hier.</div>'}
    ${D.length ? `<h3>Deine Skitage</h3><div class="list">${D.map((d, i) => `<button class="row" data-day="${i}"><span></span><span><b>${X.esc(d.name)}</b><small>${fmt(d.date, { weekday: 'short', day: 'numeric', month: 'numeric' })} · ${d.runs} Abfahrten · ${de(d.hm)} Hm</small></span><span class="num">${de(d.km)} km</span></button>`).reverse().join('')}</div>` : ''}
    ${show && !show.demo ? `<button class="more" data-go="del">Diesen Skitag löschen</button>` : ''}
    <p class="sub" style="font-size:13.5px;margin-top:14px">Dein Standort und deine Skitage bleiben auf diesem iPhone, nichts wird hochgeladen. Als Web-App kann Better Ski nur bei eingeschaltetem Bildschirm aufzeichnen, das kostet Akku. Schau während der Fahrt nicht aufs Handy.</p>`;
  if (rec) live(); if (show) { dayMap(show); $('#goday').scrollIntoView({ block: 'start' }); }
  root.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const { go, day } = b.dataset;
    if (day) return goTab(root, { ...D[+day], i: +day });
    if (go === 'start') { rec = { at: Date.now(), P: [], name: today?.name || '' }; msg = 'GPS wird gesucht …'; await dbSet('trk', rec).catch(() => {}); listen(); goTab(root); navigator.geolocation?.getCurrentPosition(async p => { const a = await areaAt(p.coords.latitude, p.coords.longitude).catch(() => null); if (rec && a) { rec.name = a.name; const h = root.querySelector('.hero h2'); if (h && !root.hidden) h.textContent = a.name; } }, () => {}, { timeout: 20000 }); }
    if (go === 'stop') { b.disabled = true; b.textContent = 'Wird ausgewertet …'; navigator.geolocation?.clearWatch(watch); clearInterval(tick); lock?.release?.().catch(() => {}); const r = rec; rec = null; const d = await finish(r.P, iso(new Date(r.at))).catch(() => analyse(r.P) && { ...analyse(r.P), date: iso(new Date(r.at)), area: '', name: r.name || 'Skitag' });
      if (d && d.runs) { D.push(d); await dbSet('days', D); } await dbDel('trk'); await goTab(root, d?.runs ? { ...d, i: D.length - 1 } : null); if (!d?.runs) $('#goday').innerHTML = '<p class="hint">Es war keine Abfahrt dabei, deshalb wurde nichts gespeichert.</p>'; }
    // Beispiel am sonnigsten Tag der Prognose
    if (go === 'demo') { b.disabled = true; b.textContent = 'Beispiel wird gerechnet …'; try { const by = X.W().by.d98cdd6d5e, day = X.dates().reduce((a, x) => (by[x]?.sun || 0) > (by[a]?.sun || 0) ? x : a), d = await finish(await demoTrack(day), day, 'd98cdd6d5e'); goTab(root, { ...d, demo: true }); } catch (x) { console.warn(x); b.textContent = 'Lädt gerade nicht'; } }
    if (go === 'del') { if (b.dataset.sure) { D.splice(show.i, 1); await dbSet('days', D); goTab(root); } else { b.dataset.sure = 1; b.textContent = 'Wirklich löschen? Das geht nicht rückgängig. Nochmal tippen.'; } }
  };
}

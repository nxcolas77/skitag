// Alle Skigebiete der Alpen (alps/, erzeugt mit tools/build_alps.py aus OpenSkiData, ODbL)
import { RESORTS } from './resorts.js';
import { get, store, digest } from './api.js';
import { runNo } from './route.js';

let all = null; const files = new Map();
export function loadAreas() {
  return all ??= get('alps/areas.json').then(j => {
    const own = Object.fromEntries(RESORTS.map(r => [r.id, r]));
    const A = j.a.map(([id, name, lat, lon, b, r, s, lo, hi, lifts, region, web, parks, box, alias]) => ({ id, name: own[id]?.name || name, own: own[id] || null, lat, lon, km: { blau: b, rot: r, schwarz: s }, tot: Math.round(b + r + s), lo, hi, lifts, region, web, parks, box, alias: own[id] ? [name, ...alias] : alias }));
    return Object.assign(A, { by: Object.fromEntries(A.map(a => [a.id, a])), at: j.at });
  }).catch(e => { all = null; throw e; });
}
const line = q => { const c = [[q[1] / 1e5, q[0] / 1e5]]; let y = q[0], x = q[1]; for (let i = 2; i < q.length; i += 2) { y += q[i]; x += q[i + 1]; c.push([x / 1e5, y / 1e5]); } return c; };
export const DIFF = { b: 'blau', r: 'rot', s: 'schwarz', x: 'Skiroute', u: '' };
// "The Challenge, 153a" -> 153a; Südtiroler Doppelnamen "A, A" nur einmal
export const runName = (name, ref) => { const no = runNo(ref), n = name.split(', ')[0]; return /^\d{1,3}[a-z]?$/i.test(n) ? `Nr. ${n}` : [no && !n.startsWith(no) ? `Nr. ${no}` : '', n].filter(Boolean).join(' '); };
// Pisten und Lifte eines Gebiets: { runs: [{ name, d, c }], lifts: [{ name, type, c }], parks: [{ name, lat, lon }] }
export function loadArea(id) {
  if (files.has(id)) return files.get(id);
  const p = get(`alps/${id}.json`).then(j => ({ runs: j.p.map(([n, ref, d, l]) => ({ name: runName(n, ref), ref: runNo(ref) || (n.length < 28 ? n : ''), d, c: line(l) })), lifts: j.l.map(([name, type, l]) => ({ name, type, c: line(l) })), parks: j.k.map(([name, lat, lon]) => ({ name: name || 'Snowpark', lat, lon })) }))
    .catch(e => { files.delete(id); throw e; });
  files.set(id, p); return p;
}
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
// Suche über Name, Ortsteile und Region. Treffer am Wortanfang zuerst, dann große Gebiete.
export function searchAreas(A, q, n = 8) {
  const w = plain(q).split(' ').filter(Boolean); if (!w.length) return [];
  return A.map(a => {
    const nm = ' ' + plain(a.name), al = a.alias.map(x => ' ' + plain(x)), rg = ' ' + plain(a.region);
    const s = Math.max(w.every(x => nm.includes(' ' + x)) ? 3 : 0, al.some(y => w.every(x => y.includes(' ' + x))) ? 2.5 : 0, w.every(x => (nm + al.join('') + rg).includes(x)) ? 1 : 0);
    return s && { a, s: s + Math.min(.45, a.tot / 700), via: s < 3 && a.alias.find(x => w.every(y => (' ' + plain(x)).includes(' ' + y))) };
  }).filter(Boolean).sort((x, y) => y.s - x.s).slice(0, n);
}

// Wetter für ein beliebiges Gebiet: gleiche Rechnung wie in der Empfehlung, Messpunkt auf drei Vierteln der Höhe
export async function areaWeather(a) {
  const key = 'aw:' + a.id, c = store.get(key); if (c && c.v === 1 && Date.now() - c.at < 3600e3) return c;
  const z = Math.round(a.lo + .75 * (a.hi - a.lo));
  const u = (h, vars) => `https://api.open-meteo.com/v1/forecast?latitude=${a.lat}&longitude=${a.lon}&elevation=${h}&hourly=${vars}&past_days=3&forecast_days=16&timezone=Europe%2FBerlin`;
  try {
    const [m, v] = await Promise.all([get(u(z, 'temperature_2m,snowfall,rain,sunshine_duration,wind_speed_10m,wind_gusts_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,snow_depth')), get(u(a.lo, 'temperature_2m,snowfall'))]);
    const w = { v: 1, at: Date.now(), z, days: digest(m, v), depth: depthNow(m) };
    for (const k of Object.keys(localStorage).filter(k => k.startsWith('skitag:aw:')).slice(0, -12)) localStorage.removeItem(k); // Speicher klein halten
    store.set(key, w); return w;
  } catch (e) { if (c) return { ...c, stale: true }; throw e; }
}
const depthNow = m => { const h = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' }).slice(0, 13).replace(' ', 'T'), i = m.hourly.time.findIndex(t => t.startsWith(h)), v = m.hourly.snow_depth[i]; return v == null ? null : Math.round(v * 100); };
// Schneehöhe aus dem Wettermodell für Gebiete, deren Website keinen Wert hergibt. Nur ein grober Anhalt.
export async function modelDepth(r) {
  const key = 'sd:' + r.id, c = store.get(key); if (c && Date.now() - c.at < 3 * 3600e3) return c.v;
  const m = await get(`https://api.open-meteo.com/v1/forecast?latitude=${r.mt.lat}&longitude=${r.mt.lon}&elevation=${r.mt.z}&hourly=snow_depth&forecast_days=1&timezone=Europe%2FBerlin`), v = depthNow(m);
  store.set(key, { at: Date.now(), v }); return v;
}
// Punkte wie in der Empfehlung, damit man jedes Gebiet vergleichen kann
export const asResort = (a, runs = []) => a.own || { id: a.id, name: a.name, region: a.region, km: a.km, park: a.parks > 1 ? 2 : a.parks, parks: [], runs: [...runs.reduce((m, r) => m.set(r.name, (m.get(r.name) || 0) + r.c.slice(1).reduce((s, p, i) => s + Math.hypot((p[0] - r.c[i][0]) * Math.cos(p[1] * Math.PI / 180), p[1] - r.c[i][1]) * 111.2, 0)), new Map())].filter(([n]) => n).map(([n, km]) => ({ n, km })) };

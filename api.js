import { RESORTS } from './resorts.js';
export const get = async u => { const r = await fetch(u, AbortSignal.timeout ? { signal: AbortSignal.timeout(12000) } : {}); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); };
export const store = {
  get(k, f = null) { try { return JSON.parse(localStorage.getItem('skitag:' + k)) ?? f; } catch { return f; } },
  set(k, v) { try { localStorage.setItem('skitag:' + k, JSON.stringify(v)); } catch { /* Speicher voll: egal */ } },
};
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };

const sum = a => a.reduce((x, y) => x + (y ?? 0), 0);
const mean = a => { const b = a.filter(x => x != null); return b.length ? sum(b) / b.length : null; };
const r1 = x => x == null ? null : Math.round(x * 10) / 10;

// Skitag = 9 bis 16 Uhr. Sonne/Schnee gelten laut Open-Meteo für die Stunde DAVOR, daher +1.
export function digest(m, v) {
  const H = m.hourly, n = H.time.length / 24, out = {};
  for (let i = 3; i < n; i++) {
    const o = i * 24, at = k => H[k].slice(o + 9, o + 17), prev = k => H[k].slice(o + 10, o + 17);
    if (at('temperature_2m').some(x => x == null)) continue;
    out[H.time[o].slice(0, 10)] = {
      temp: r1(mean(at('temperature_2m'))), wind: r1(mean(at('wind_speed_10m'))), gust: Math.round(Math.max(...at('wind_gusts_10m'))),
      low: Math.round(mean(at('cloud_cover_low'))), mid: Math.round(mean(at('cloud_cover_mid'))), high: Math.round(mean(at('cloud_cover_high'))),
      vis: mean(at('visibility')), sun: r1(sum(prev('sunshine_duration')) / 3600),
      snowSki: r1(sum(prev('snowfall'))), rainSki: r1(sum(prev('rain'))),
      snowDay: r1(sum(H.snowfall.slice(o, o + 24))), fresh: r1(sum(H.snowfall.slice(o - 62, o + 10))), // 72 h bis 9 Uhr
      warm48: r1(Math.max(...H.temperature_2m.slice(o - 38, o + 13))),
      // Für die Schneeart: Temperatur und Böen, gewichtet nach Schneefall der letzten 72 h; Regen im selben Zeitraum
      ...(() => { let w = 0, t = 0, g = 0; for (let k = o - 62; k < o + 10; k++) { const f = H.snowfall[k] || 0; w += f; t += f * H.temperature_2m[k]; g += f * H.wind_gusts_10m[k]; }
        return { snowT: w ? r1(t / w) : null, snowGust: w ? Math.round(g / w) : null, rain72: r1(sum(H.rain.slice(o - 62, o + 10))), morning: r1(H.temperature_2m[o + 8]) }; })(),
      vTemp: r1(mean(v.hourly.temperature_2m.slice(o + 9, o + 17))), vSnow: r1(sum(v.hourly.snowfall.slice(o, o + 24))),
      hours: [9, 10, 11, 12, 13, 14, 15, 16].map(x => [x, Math.round(H.temperature_2m[o + x]), Math.round(H.wind_gusts_10m[o + x]),
        Math.round((H.sunshine_duration[o + x] ?? 0) / 60), r1(H.snowfall[o + x]), Math.round(H.cloud_cover[o + x])]),
      // Abends 18 bis 21 Uhr, fürs Nachtskifahren (Schnee/Regen wieder je Stunde davor)
      eve: { temp: r1(mean(H.temperature_2m.slice(o + 18, o + 22))), gust: Math.round(Math.max(...H.wind_gusts_10m.slice(o + 18, o + 22))),
        snow: r1(sum(H.snowfall.slice(o + 19, o + 23))), rain: r1(sum(H.rain.slice(o + 19, o + 23))), low: Math.round(mean(H.cloud_cover_low.slice(o + 18, o + 22))) },
    };
  }
  return out;
}

export async function loadWeather(force) {
  const c = store.get('weather');
  if (!force && c && c.v === 4 && Date.now() - c.at < 3600e3) return c;
  const join = (f) => RESORTS.map(f).join(',');
  const url = (pts, vars) => `https://api.open-meteo.com/v1/forecast?latitude=${join(r => pts(r).lat)}&longitude=${join(r => pts(r).lon)}&elevation=${join(r => pts(r).z)}&hourly=${vars}&past_days=3&forecast_days=16&timezone=Europe%2FBerlin`;
  try {
    const [m, v] = await Promise.all([
      get(url(r => r.mt, 'temperature_2m,snowfall,rain,sunshine_duration,wind_speed_10m,wind_gusts_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility')),
      get(url(r => r.access[0], 'temperature_2m,snowfall')),
    ]);
    const w = { v: 4, at: Date.now(), by: Object.fromEntries(RESORTS.map((r, i) => [r.id, digest(m[i], v[i])])) };
    store.set('weather', w); return w;
  } catch (e) { if (c) return { ...c, stale: true }; throw e; }
}

// Neuester verfügbarer Lagebericht (morgen, heute, gestern) der europäischen Lawinenwarndienste
export async function loadAvalanche() {
  const t = iso(new Date()), by = {};
  await Promise.all([1, 0, -1].map(async n => {
    const d = addDays(t, n);
    try {
      const R = (await get(`https://static.avalanche.report/eaws_bulletins/${d}/${d}.ratings.json`)).maxDangerRatings;
      by[d] = Object.fromEntries(RESORTS.map(r => [r.id, { max: R[r.av], low: R[r.av + ':low'], high: R[r.av + ':high'] }]));
    } catch { /* Bericht für diesen Tag noch nicht da */ }
  }));
  return by;
}
export const dangerFor = (av, id, date) => av?.[date]?.[id]?.max ? { ...av[date][id], date } : null;
export const latestDanger = (av, id) => { const d = Object.keys(av || {}).sort().reverse().find(k => av[k][id]?.max); return d ? { ...av[d][id], date: d } : null; };

// Fahrzeit ab Start zu allen Talstationen; pro Gebiet zählt die schnellste
export async function loadDrive(s) {
  const key = `drive:${RESORTS.length}:${s.lat},${s.lon}`, c = store.get(key); if (c) return c;
  const pts = RESORTS.flatMap(r => r.access.map(a => ({ id: r.id, ...a })));
  const j = await get(`https://router.project-osrm.org/table/v1/driving/${s.lon},${s.lat};${pts.map(p => p.lon + ',' + p.lat).join(';')}?sources=0&annotations=duration`);
  const out = {};
  pts.forEach((p, i) => { const m = j.durations[0][i + 1]; if (m != null && (!out[p.id] || m / 60 < out[p.id].min)) out[p.id] = { min: Math.round(m / 60), at: p }; });
  store.set(key, out); return out;
}
export const searchPlace = async q => ((await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=de`)).results || [])
  .filter(x => ['DE', 'AT', 'CH', 'IT', 'LI'].includes(x.country_code))
  .map(x => ({ name: x.name, sub: [x.admin3 || x.admin2, x.country].filter(Boolean).join(', '), lat: +x.latitude.toFixed(2), lon: +x.longitude.toFixed(2) }));

// Offene Lifte: wird mehrmals täglich automatisch von den Websites der Skigebiete gelesen (tools/lifts.py)
export async function loadLifts() {
  try { const j = await get('lifts.json?t=' + Math.floor(Date.now() / 6e5)); return Object.fromEntries(Object.entries(j).filter(([, x]) => Date.now() - x.at < 36 * 3600e3)); }
  catch { return {}; }
}

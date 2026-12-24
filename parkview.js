// Snowpark-Ansicht: Rangliste der Parks im Alpenraum nach Ausstattung, Wetter am Park und Fahrzeit.
import { RESORTS } from './resorts.js';
import { PARKS } from './parks.js';
import { lerp, sightIndex, windchill, veil } from './score.js';
import { snowCast } from './snow.js';
import { store, get, digest } from './api.js';

const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
export const MIX = { all: 'Alles', kick: 'Mehr Kicker', jib: 'Mehr Rails' };

// Wetter für alle Parks, auf Parkhöhe; eine Abfrage, eine Stunde gültig
export async function loadParkWeather(force) {
  const c = store.get('pweather');
  if (!force && c && c.v === 1 && c.n === PARKS.length && Date.now() - c.at < 3600e3) return c;
  const join = f => PARKS.map(f).join(',');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${join(p => p.lat)}&longitude=${join(p => p.lon)}&elevation=${join(p => p.z ?? 'nan')}`
    + '&hourly=temperature_2m,snowfall,rain,sunshine_duration,wind_speed_10m,wind_gusts_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility'
    + '&past_days=3&forecast_days=10&timezone=Europe%2FBerlin';
  try {
    const m = await get(url), L = Array.isArray(m) ? m : [m];
    const w = { v: 1, n: PARKS.length, at: Date.now(), by: Object.fromEntries(PARKS.map((p, i) => [p.id, digest(L[i], L[i])])) };
    store.set('pweather', w); return w;
  } catch (e) { if (c) return { ...c, stale: true }; throw e; }
}

// Fahrzeit ab Start zu jedem Park: bei Gebieten der App bis zur schnellsten Talstation, sonst bis zur nächsten Straße am Park.
// (Direkt zum Park führt die Route sonst über gesperrte Forststraßen den Berg hinauf.)
export async function loadParkDrive(s) {
  const key = `pdrive2:${PARKS.length}:${s.lat},${s.lon}`, c = store.get(key); if (c) return c;
  const pts = PARKS.flatMap(p => (RESORTS.find(r => r.id === p.rid)?.access || [p]).map(a => ({ id: p.id, lat: a.lat, lon: a.lon })));
  const out = {}, J = await Promise.all([0, 1].map(k => pts.filter((_, i) => i % 2 === k)).map(async L => [L, await get(`https://router.project-osrm.org/table/v1/driving/${s.lon},${s.lat};${L.map(p => p.lon + ',' + p.lat).join(';')}?sources=0&annotations=duration`)]));
  for (const [L, j] of J) L.forEach((p, i) => { const m = j.durations[0][i + 1]; if (m != null) out[p.id] = Math.min(out[p.id] ?? 1e9, Math.round(m / 60)); });
  store.set(key, out); return out;
}

// Ausstattung 0 bis 100; bei geschätzten Angaben nur die Sterne
export function quality(p, mix) {
  let q;
  if (p.q != null) q = p.q;
  else if (p.rough || !p.n) q = [0, 20, 30, 40, 52, 64][p.stars || 3];
  else q = .7 * lerp(p.n, [[8, 25], [25, 55], [50, 80], [95, 100]]) + .3 * (p.stars || 3) * 20;
  q += (p.pipe === 'Superpipe' ? 6 : p.pipe ? 3 : 0) + (p.lift ? 3 : 0) + (p.shape ? 3 : 0);
  const known = !p.rough && p.kick && p.jib;
  if (mix === 'kick') q = known ? .45 * q + .55 * lerp(p.kick, [[2, 15], [8, 55], [16, 85], [28, 100]]) : q * .88;
  if (mix === 'jib') q = known ? .45 * q + .55 * lerp(p.jib, [[4, 15], [15, 55], [30, 85], [60, 100]]) : q * .88;
  return Math.round(clamp(q));
}

// Bedingungen am Park für einen Tag, 0 bis 100
export function conditions(d) {
  const sun = lerp(d.sun * (1 - veil(d)), [[0, 0], [2, 35], [4, 70], [6, 100]]), sight = sightIndex(d);
  const wind = lerp(d.gust, [[20, 100], [35, 80], [50, 40], [70, 0]]); // Kicker sind windempfindlicher als Pisten
  const temp = lerp(windchill(d.temp, d.wind), [[-22, 0], [-15, 30], [-8, 80], [-3, 100], [5, 100], [10, 60]]);
  const snow = snowCast(d, 'park').main;
  return { v: Math.round(.25 * sun + .27 * sight + .2 * wind + .13 * temp + .15 * snow.q), sun, sight, wind, snow };
}

const drivePen = (min, days) => min == null ? 0 : lerp(min, [[75, 0], [150, 8], [210, 14], [300, 26], [480, 42]]) / Math.sqrt(days);

export function rankParks(PW, PD, dates, mix) {
  return PARKS.map(p => {
    const D = dates.map(t => PW?.by[p.id]?.[t]).filter(Boolean), q = quality(p, mix), min = PD?.[p.id];
    const C = D.map(conditions), cond = C.length ? Math.round(C.reduce((a, c) => a + c.v, 0) / C.length) : null;
    const score = Math.round(clamp((cond == null ? q : .45 * q + .55 * cond) - drivePen(min, dates.length)));
    return { p, q, cond, c: C[0], d: D[0], min, score };
  }).sort((a, b) => b.score - a.score);
}

const N = (x, one, many) => `${x} ${x === 1 ? one : many}`;
export function featText(p) {
  if (p.rough || !p.n) return p.lines ? `Lines: ${p.lines}` : 'Wie viele Obstacles es gibt, ist nicht bekannt';
  const parts = p.kick || p.jib ? [p.kick && N(p.kick, 'Kicker', 'Kicker'), p.jib && N(p.jib, 'Rail oder Box', 'Rails und Boxen')] : [N(p.n, 'Obstacle', 'Obstacles')];
  return [...parts, p.pipe].filter(Boolean).join(' · ');
}
export const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
export const SOURCE = 'Parkdaten: Snowpark Directory der World Snowboard Federation, Stand Dezember 2026, dazu drei Parks aus OpenStreetMap. Das Setup ändert sich während der Saison, die Zahlen sind ohne Gewähr.';

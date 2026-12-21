// Bewertungslogik: reine Funktionen, keine Netzwerkzugriffe.
import { snowCast } from './snow.js';
export const PREFS = {
  piste:  { label: 'Piste',      w: { sun: 22, sight: 21, crowd: 15, snowq: 14, terrain: 11, wind: 10, temp: 7 } },
  powder: { label: 'Tiefschnee', w: { snow: 46, sight: 22, wind: 12, cold: 8, temp: 6, crowd: 6 } },
  park:   { label: 'Snowpark',   w: { park: 34, sun: 20, sight: 18, wind: 16, temp: 8, crowd: 4 } },
};
const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
// Stückweise linear: pts = [[x, y], ...] aufsteigend in x
export function lerp(x, pts) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
}
// Schleierwolken: Open-Meteo zählt Sonne auch durch dünne Wolken voll, hier bis zu 40 % Abzug
export const veil = d => lerp(Math.max(d.high, d.mid), [[45, 0], [100, .4]]);
export const windchill = (t, v) => (t > 10 || v < 5) ? t : 13.12 + .6215 * t - 11.37 * v ** .16 + .3965 * t * v ** .16;

export function sightIndex(d) {
  let s = 100 - d.low * .6 - d.mid * .3 - d.high * .05;
  s -= clamp(d.snowSki * 5, 0, 35) + clamp(d.rainSki * 8, 0, 30);
  if (d.vis != null) s = Math.min(s, lerp(d.vis, [[100, 5], [1000, 30], [5000, 70], [15000, 100]]));
  return Math.max(clamp(s), clamp(d.sun / 7 * 90 * (1 - lerp(d.low, [[40, 0], [100, .5]])))); // Sonne schlägt Bewölkung, außer bei viel tiefen Wolken (Nebelgefahr)
}

// Ferienfenster grob: Weihnachten, Fasching/Semesterferien, Ostern 2027
const HOLIDAYS = [['12-24', '01-06', 38], ['02-01', '02-20', 24], ['03-20', '04-04', 12]];
export function crowdIndex(date, r, d, driveMin) {
  const wd = new Date(date + 'T12:00').getDay(), md = date.slice(5);
  let c = [66, 20, 20, 22, 25, 40, 74][wd];
  for (const [a, b, add] of HOLIDAYS) if (a <= b ? md >= a && md <= b : md >= a || md <= b) c += add;
  c += lerp(d.sun, [[0, -12], [3, 0], [6, 8]]);
  const km = r.km.blau + r.km.rot + r.km.schwarz;
  c += lerp(km, [[15, 8], [60, 3], [150, -4], [280, -8]]);
  if ((wd === 0 || wd === 6) && driveMin != null) c += lerp(driveMin, [[60, 8], [120, 2], [180, -5]]);
  return clamp(c, 5, 100);
}

export function parts(r, d, crowd) {
  const km = r.km.blau + r.km.rot + r.km.schwarz, feels = windchill(d.temp, d.wind);
  const longest = Math.max(0, ...r.runs.map(x => x.km));
  return {
    sun: lerp(d.sun * (1 - veil(d)), [[0, 0], [2, 35], [4, 70], [6, 100]]),
    sight: sightIndex(d),
    wind: lerp(d.gust, [[20, 100], [40, 75], [60, 30], [80, 0]]),
    temp: lerp(feels, [[-25, 0], [-18, 25], [-10, 75], [-5, 100], [3, 100], [9, 55]]),
    cold: lerp(d.warm48, [[-3, 100], [0, 65], [3, 20], [6, 0]]),
    snow: lerp(d.fresh, [[0, 0], [5, 15], [15, 45], [30, 75], [60, 100]]),
    crowd: 100 - crowd,
    terrain: .6 * lerp(km, [[10, 5], [40, 35], [100, 70], [200, 100]]) + .4 * lerp(longest, [[1, 10], [2.5, 60], [4.5, 100]]),
    park: [0, 45, 100][r.park],
    snowq: snowCast(d, 'piste').main.q, // Pistenqualität: eisig 15 bis frisch präpariert 100
  };
}

export function scoreDay(r, d, date, pref, driveMin, danger) {
  const crowd = crowdIndex(date, r, d, driveMin), p = parts(r, d, crowd), w = PREFS[pref].w;
  let s = 0; for (const k in w) s += w[k] * p[k] / 100;
  // Harte Minuspunkte: schlechte Sicht zuerst, dann Sturm und Eiseskälte
  s *= lerp(p.sight, [[10, .45], [30, .7], [50, 1]]);
  s *= lerp(d.gust, [[55, 1], [80, .55]]);
  s *= lerp(windchill(d.temp, d.wind), [[-26, .6], [-17, 1]]);
  s *= lerp(d.rainSki, [[.5, 1], [6, .6]]);
  if (pref === 'powder') s *= lerp(d.fresh, [[0, .4], [10, .8], [20, 1]]);
  if (pref === 'park' && !r.park) s = Math.min(s, 15);
  if (pref === 'powder' && danger >= 4) s = Math.min(s, 35);
  else if (pref === 'powder' && danger === 3) s *= .92;
  return { score: Math.round(clamp(s)), parts: p, crowd: Math.round(crowd), feels: windchill(d.temp, d.wind) };
}

// Kurze Anfahrt gewinnt bei ähnlichem Ergebnis (max. 10 Punkte Abzug)
export const drivePenalty = (min, days) => lerp(min, [[75, 0], [150, 7], [210, 10]]) / Math.sqrt(days);

export function verdict(pref, days) {
  const avg = f => days.reduce((a, x) => a + f(x), 0) / days.length, plus = [], minus = [];
  const sun = avg(x => x.d.sun), sight = avg(x => x.s.parts.sight), gust = Math.max(...days.map(x => x.d.gust)),
        fresh = Math.max(...days.map(x => x.d.fresh)), crowd = avg(x => x.s.crowd), feels = Math.min(...days.map(x => x.s.feels));
  const n = days.length > 1 ? ' pro Tag' : '';
  if (sun >= 4) plus.push(`${h(sun)} Std. Sonne${n}`); else if (sun < 1.5) minus.push('kaum Sonne');
  if (sun >= 3 && avg(x => veil(x.d)) > .2) minus.push('Sonne oft hinter Schleierwolken');
  if (sight >= 70) plus.push('gute Sicht'); else if (sight < 45) minus.push('schlechte Sicht');
  if (fresh >= 10) plus.push(`${Math.round(fresh)} cm Neuschnee`); else if (pref === 'powder') minus.push('wenig Neuschnee');
  if (gust <= 35) plus.push('wenig Wind'); else if (gust >= 55) minus.push(`Böen bis ${Math.round(gust)} km/h`);
  if (feels <= -16) minus.push(`gefühlt ${Math.round(feels)} °C`);
  if (pref === 'piste') { const q = Math.min(...days.map(x => x.s.parts.snowq)); if (q <= 20) minus.push('eisige Piste'); else if (q <= 50) minus.push('Piste mal hart, mal sulzig'); else if (q >= 100) plus.push('frisch präparierter Neuschnee'); }
  if (crowd <= 35) plus.push('wohl wenig los'); else if (crowd >= 75) minus.push('wohl sehr voll');
  return { plus, minus };
}
export const h = x => (Math.round(x * 2) / 2).toLocaleString('de-DE');

// Offene Lifte/Pisten: Stand von heute, zählt für heute und morgen voll, bis in 3 Tagen halb
export function openShare(l) {
  if (!l) return null;
  if (l.lifts?.[0] === 0) return 0;
  const v = [l.lifts, l.km || l.slopes].filter(x => x?.[1]).map(x => x[0] / x[1]);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
export function openFactor(l, pref, ahead) {
  const o = openShare(l); if (o == null || ahead > 3) return 1;
  const f = lerp(o, pref === 'piste' ? [[0, .15], [.3, .7], [.75, 1]] : [[0, .15], [.2, .85], [.5, 1]]);
  return ahead <= 1 ? f : (1 + f) / 2;
}

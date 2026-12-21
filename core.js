// Rangliste und Mitteilungstext: gemeinsam genutzt von App (app.js) und Hintergrunddienst (sw.js)
import { RESORTS } from './resorts.js';
import { scoreDay, drivePenalty, openFactor, verdict } from './score.js';
import { iso, addDays, dangerFor, latestDanger } from './api.js';

export const dt = s => new Date(s + 'T12:00');
export const fmt = (s, o) => dt(s).toLocaleDateString('de-DE', o);
export const range = (date, n) => Array.from({ length: n }, (_, i) => addDays(date, i));
export const ahead = d => Math.round((dt(d) - dt(iso(new Date()))) / 864e5);
export const cap = s => s[0].toUpperCase() + s.slice(1);

// c = { W: Wetter, AV: Lawinen, LI: Lifte, DR: Fahrzeiten }
export function dayScore(c, r, x, d, pref) { // Wetterpunkte mal Anteil offener Anlagen
  const a = dangerFor(c.AV, r.id, d) || latestDanger(c.AV, r.id), s = scoreDay(r, x, d, pref, c.DR?.[r.id]?.min, a?.max), f = openFactor(c.LI[r.id], pref, ahead(d));
  return { ...s, score: Math.round(s.score * f), base: s.score, f };
}
export function rankAll(c, date, n, pref, max) {
  return RESORTS.map(r => {
    const drive = c.DR?.[r.id], days = [];
    if (drive && drive.min > max) return null;
    for (const d of range(date, n)) {
      const x = c.W.by[r.id][d]; if (!x) return null;
      days.push({ date: d, d: x, s: dayScore(c, r, x, d, pref) });
    }
    const raw = days.reduce((a, x) => a + x.s.score, 0) / n;
    return { r, drive, days, score: Math.max(0, Math.round(raw - (drive ? drivePenalty(drive.min, n) : 0))) };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
}

export const nextSaturday = today => { let d = addDays(today, 1); while (dt(d).getDay() !== 6) d = addDays(d, 1); return d; };

// Entscheidet, was die Morgenmitteilung sagt. watch = { date, days, pref, max, drive, auto, last:{id,name,score} }
// Ergebnis: { title, body, watch (neuer Stand oder null), stop }
export function notice(watch, c, today = iso(new Date())) {
  if (watch && addDays(watch.date, watch.days - 1) < today) watch = watch.auto ? { ...watch, date: nextSaturday(today), days: 1, max: watch.max1 || watch.max, last: null } : null;
  if (!watch) return { title: 'Skitag vorbei', body: 'Es ist kein Skitag mehr gemerkt. Mitteilungen sind jetzt aus.', watch: null, stop: true };
  const L = rankAll({ ...c, DR: watch.drive }, watch.date, watch.days, watch.pref, watch.max), top = L[0];
  const day = watch.date === today ? 'Heute' : fmt(watch.date, { weekday: 'short', day: 'numeric', month: 'numeric' });
  if (!top) return { title: `${day}: noch keine Prognose`, body: 'Für deinen Tag gibt es noch keine Wetterdaten.', watch, stop: false };
  const was = watch.last, old = was && L.find(x => x.r.id === was.id);
  // Erst ab 3 Punkten Vorsprung wechseln, sonst springt die Empfehlung bei Gleichstand hin und her
  const pick = old && top.r.id !== was.id && top.score - old.score < 3 ? old : top, v = verdict(watch.pref, pick.days);
  const why = [cap((v.plus.length ? v.plus : ['wenig, was dafür spricht']).slice(0, 3).join(', ')), v.minus.length ? 'aber ' + v.minus.slice(0, 2).join(', ') : ''].filter(Boolean).join(', ') + '.';
  const next = { ...watch, last: { id: pick.r.id, name: pick.r.name, score: pick.score } };
  if (was && pick.r.id !== was.id) return { title: `${day}: jetzt ${pick.r.name}`, body: `${pick.score} Punkte statt ${was.name}${old ? ` (nur noch ${old.score})` : ''}. ${why}`, watch: next, stop: false };
  const diff = was && was.score !== pick.score ? ` (zuletzt ${was.score})` : '';
  return { title: `${day}: ${was ? 'weiterhin ' : ''}${pick.r.name}`, body: `${pick.score} Punkte${diff}. ${why}`, watch: next, stop: false };
}

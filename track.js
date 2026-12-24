// Auswertung eines aufgezeichneten Skitags: reine Rechnung ohne Netz und Anzeige. P = [{ t (ms), lat, lon, z, acc }]
const rad = x => x * Math.PI / 180;
export const dist = (a, b) => 6371000 * Math.hypot(rad(b.lon - a.lon) * Math.cos(rad(a.lat)), rad(b.lat - a.lat));

export function clean(P) {
  const Q = []; // ungenaue Punkte und Sprünge (über 150 km/h) weglassen
  for (const p of P) { if (p.z == null || p.acc > 50) continue; const l = Q.at(-1); if (l && (p.t <= l.t || dist(l, p) / ((p.t - l.t) / 1000) > 42)) continue; Q.push({ ...p }); }
  // Höhe glätten: GPS-Höhe schwankt um viele Meter. Mittel über 20 Sekunden.
  let i = 0, j = 0, s = 0; const z = Q.map(p => { while (j < Q.length && Q[j].t <= p.t + 1e4) s += Q[j++].z; while (Q[i].t < p.t - 1e4) s -= Q[i++].z; return s / (j - i); });
  Q.forEach((p, k) => { p.z = z[k]; }); return Q;
}
// Abfahrten und Lifte: eine Richtung gilt, bis es 25 m in die andere geht
export function legs(Q, turn = 25) {
  const out = []; if (Q.length < 3) return out; let s = 0, ext = 0, dir = 0;
  for (let i = 1; i < Q.length; i++) {
    const gap = Q[i].t - Q[i - 1].t > 15 * 60e3;
    if (!dir) { if (Math.abs(Q[i].z - Q[s].z) >= turn) { dir = Math.sign(Q[i].z - Q[s].z); ext = i; } }
    else if ((Q[i].z - Q[ext].z) * dir > 0) ext = i;
    else if ((Q[ext].z - Q[i].z) * dir >= turn) { out.push([dir, s, ext]); s = ext; dir = -dir; ext = i; }
    if (gap) { if (dir && ext > s) out.push([dir, s, ext]); s = ext = i; dir = 0; }
  }
  if (dir && ext > s) out.push([dir, s, ext]);
  return out.map(([d, a, b]) => ({ down: d < 0, a, b, vert: Math.abs(Q[b].z - Q[a].z) })).filter(l => l.vert >= 30);
}
// sun(t, lat, lon) = 0..1 und nameAt(lat, lon) kommen von außen
export function analyse(P, { sun, nameAt } = {}) {
  const Q = clean(P); if (Q.length < 3) return null; const L = legs(Q), cum = [0]; for (let i = 1; i < Q.length; i++) cum.push(cum[i - 1] + dist(Q[i - 1], Q[i]));
  let km = 0, hm = 0, top = 0, steep = null, runs = 0, longest = 0; const names = {};
  for (const l of L) {
    if (!l.down) continue; const len = Math.hypot(cum[l.b] - cum[l.a], l.vert); runs++; km += len / 1000; hm += l.vert; longest = Math.max(longest, len / 1000);
    for (let i = l.a, j = l.a, k = l.a; i <= l.b; i++) {
      while (j < l.b && Q[j].t < Q[i].t + 1e4) j++; const dt = (Q[j].t - Q[i].t) / 1000; if (dt >= 8 && dt <= 30) top = Math.max(top, (cum[j] - cum[i]) / dt * 3.6); // schnellste 10 Sekunden
      while (k < l.b && cum[k] - cum[i] < 120) k++; const dx = cum[k] - cum[i]; if (dx >= 100 && dx < 400) { const g = (Q[i].z - Q[k].z) / dx; if (!steep || g > steep.g) steep = { g, i: (i + k) >> 1 }; } // steilstes Stück über 120 m
    }
    const m = Q[(l.a + l.b) >> 1], n = nameAt?.(m.lat, m.lon); if (n) names[n] = (names[n] || 0) + 1;
  }
  let sunSec = 0; if (sun) for (let i = 1; i < Q.length; i++) { const dt = (Q[i].t - Q[i - 1].t) / 1000; if (dt < 300) sunSec += dt * sun(Q[i].t, Q[i].lat, Q[i].lon); }
  const step = Math.max(1, Math.ceil(Q.length / 1500));
  return { from: Q[0].t, to: Q.at(-1).t, km: +km.toFixed(1), hm: Math.round(hm), runs, lifts: L.filter(l => !l.down).length, top: Math.round(top), longest: +longest.toFixed(1), hi: Math.round(Math.max(...Q.map(p => p.z))),
    steep: steep && { deg: Math.round(Math.atan(steep.g) * 180 / Math.PI), pct: Math.round(steep.g * 100), name: nameAt?.(Q[steep.i].lat, Q[steep.i].lon) || '' }, sunH: sun ? +(sunSec / 3600).toFixed(1) : null,
    fav: Object.entries(names).sort((a, b) => b[1] - a[1])[0]?.[0] || '', line: Q.filter((p, i) => i % step === 0 || i === Q.length - 1).map(p => [+p.lon.toFixed(5), +p.lat.toFixed(5)]) };
}
export function season(D) {
  const sum = k => D.reduce((s, d) => s + (d[k] || 0), 0), best = f => D.reduce((m, d) => !m || f(d) > f(m) ? d : m, null);
  return { days: new Set(D.map(d => d.date)).size, km: Math.round(sum('km') * 10) / 10, hm: sum('hm'), runs: sum('runs'), sunH: Math.round(sum('sunH') * 10) / 10, areas: new Set(D.map(d => d.area).filter(Boolean)).size, steep: best(d => d.steep?.deg || 0), fast: best(d => d.top || 0) };
}
// Saison läuft von August bis Juli
export const seasonOf = d => { const y = +d.slice(0, 4) - (+d.slice(5, 7) < 8 ? 1 : 0); return `${y}/${String(y + 1).slice(2)}`; };

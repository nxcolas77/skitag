// Fenster zu einer empfohlenen Runde: Lift und Abfahrten im 3D-Gelände, Höhenprofil, Steilheit, Kurven und ein Flug die Piste hinunter
import { route, meters, runNo } from './route.js';
import { loadArea } from './alps.js';
import { showRuns, showWay, showMe, alive } from './mapview.js';
import { openMap, closeMaps, fail, lookFree } from './explore.js';

const SHORT = { blau: 'b', rot: 'r', schwarz: 's', route: 'x' }, RANK = { blau: 1, rot: 2, schwarz: 3, route: 4 }, NAMES = { blau: 'blau', rot: 'rot', schwarz: 'schwarz', route: 'Skiroute' };
const CC = { blau: '#2d7dd2', rot: '#d63a3a', schwarz: '#1b1b1b', route: '#e08a1e' }, rad = Math.PI / 180, de = x => Math.round(x).toLocaleString('de-DE');
// Schritte des Navis als Kartenlinien
export const lines = (N, all) => all.map(s => ({ k: s.k, d: s.k === 0 ? SHORT[N.f[s.f]?.[3]] || '' : '', c: s.nodes.map(v => [N.n[v][1], N.n[v][0]]) }));

// Linie alle `step` Meter abtasten: [lat, lon, Höhe], Höhe leicht geglättet
function resample(N, nodes, step = 20) {
  const P = nodes.map(v => N.n[v]).filter((p, i, a) => !i || p !== a[i - 1]), out = []; let rest = 0, z = P.find(p => p[2] != null)?.[2] || 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], m = meters(a, b), za = a[2] ?? z, zb = b[2] ?? za; z = zb; let x = rest; for (; x < m; x += step) { const t = x / m; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, za + (zb - za) * t]); } rest = x - m; }
  const l = P.at(-1); if (l) out.push([l[0], l[1], l[2] ?? z]);
  return out.map((p, i) => { const w = out.slice(Math.max(0, i - 2), i + 3); return [p[0], p[1], w.reduce((s, q) => s + q[2], 0) / w.length]; });
}
const head = (a, b) => Math.atan2((b[1] - a[1]) * Math.cos(a[0] * rad), b[0] - a[0]) / rad, turn = (a, b) => ((b - a + 540) % 360) - 180;
export function shape(N, nodes) {
  const P = resample(N, nodes), len = P.reduce((s, p, i) => i ? s + meters(P[i - 1], p) : 0, 0), drop = P[0][2] - P.at(-1)[2]; let steep = 0, bend = 0;
  for (let i = 0; i + 5 < P.length; i++) steep = Math.max(steep, (P[i][2] - P[i + 5][2]) / 100); // steilste 100 Meter
  for (let i = 3; i + 3 < P.length; i += 3) bend += Math.abs(turn(head(P[i - 3], P[i]), head(P[i], P[i + 3]))); // Richtungswechsel alle 60 Meter
  return { P, len, drop, avg: Math.atan(drop / (len || 1)) / rad, max: Math.atan(steep) / rad, bend: len > 200 ? bend / (len / 1000) : 0 };
}
export const bendText = b => b < 110 ? 'eher gerade' : b < 230 ? 'einige Kurven' : 'kurvig';
export const steepText = (avg, max) => avg >= 17 || max >= 25 ? 'steil' : avg >= 13 || max >= 20 ? 'mittelsteil' : avg >= 8 ? 'gemütlich' : 'flach';

// Abfahrten einer Runde: je Piste der Weg von der Bergstation über diese Piste zurück zur Talstation
export function descents(N, c, shut = new Set()) {
  const L = N.f[c.li], [bot, top] = L[4], z = v => N.n[v][2] || 0, lifts = N.f.flatMap((f, i) => f[0] === 'l' ? [i] : []), noLift = new Set([...lifts, ...shut]), G = new Map();
  for (const j of c.runs) { const f = N.f[j]; if (/aufstieg|skitour/i.test(f[1] || '')) continue; const no = runNo(f[2]), n = (f[1] || '').split(', ')[0], key = no || n || f[2] || ''; const g = G.get(key) || { name: '', no, ids: [], diff: f[3] }; g.ids.push(j); if (n && !g.name) g.name = n; if ((RANK[f[3]] || 0) > (RANK[g.diff] || 0)) g.diff = f[3]; G.set(key, g); }
  const real = r => r && !r.all.some(s => s.k === 1 || s.k === 3) ? r.all : null, go = (a, b, no) => a === b ? [] : real(route(N, a, [b], no));
  const out = [];
  for (const [key, g] of G) {
    const own = new Set(g.ids), V = g.ids.flatMap(j => N.f[j][4]), hi = V.reduce((a, b) => z(b) > z(a) ? b : a), lo = V.reduce((a, b) => z(b) < z(a) ? b : a);
    const only = new Set(N.f.flatMap((f, i) => own.has(i) ? [] : [i])), big = [...g.ids].sort((a, b) => N.f[b][4].length - N.f[a][4].length)[0], B = N.f[big][4];
    let mid = go(hi, lo, only), a = hi, b = lo; if (!mid?.length) { a = B[0]; b = B.at(-1); mid = [{ k: 0, f: big, t: 0, nodes: B }]; }
    const s = shape(N, mid.flatMap(x => x.nodes)); if (s.len < 60 || s.drop < 8) continue;
    const pre = go(top, a, noLift), post = go(b, bot, noLift), all = [...(pre || []), ...mid, ...(post || [])];
    out.push({ title: g.no ? `Nr. ${g.no}${g.name && g.name !== g.no ? ` ${g.name}` : ''}` : g.name || (key ? key : 'Piste ohne Namen'), named: !!key, diff: g.diff, own: s, all, full: !!(pre && post), way: shape(N, (pre && post ? all : mid).flatMap(x => x.nodes)), steps: pre && post ? all : mid });
  }
  const named = out.filter(x => x.named); return (named.length ? named : out).sort((a, b) => b.own.len - a.own.len).slice(0, 8);
}
function profile(w) {
  const P = w.P, W = 320, H = 84, lo = Math.min(...P.map(p => p[2])), hi = Math.max(...P.map(p => p[2])), x = i => (i / (P.length - 1) * W).toFixed(1), y = p => (6 + (hi - p[2]) / (hi - lo || 1) * (H - 12)).toFixed(1), L = P.map((p, i) => `${x(i)},${y(p)}`).join(' ');
  return `<svg class="prof" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Höhenprofil von ${de(hi)} auf ${de(lo)} Meter"><polygon points="0,${H} ${L} ${W},${H}"/><polyline points="${L}"/><line id="pnow" x1="0" x2="0" y1="0" y2="${H}" hidden/></svg><div class="profl"><span>${de(P[0][2])} m</span><span>${(w.len / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km</span><span>${de(P.at(-1)[2])} m</span></div>`;
}

let fly = 0; const stop = () => { cancelAnimationFrame(fly); fly = 0; };
// Kamera folgt der Piste, der Blick geht ein Stück voraus und dreht weich mit
function flight(map, w, tick, end) {
  stop(); const P = w.P, ms = Math.min(38e3, Math.max(12e3, w.len / 1000 * 11e3)); let t0 = 0, dir = head(P[0], P[Math.min(P.length - 1, 10)]);
  const at = u => { const i = Math.min(P.length - 1, Math.max(0, u)), a = P[Math.floor(i)], b = P[Math.ceil(i)], t = i % 1; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  let last = 0; const step = now => {
    if (!alive(map)) return stop(); t0 ||= now; const u = Math.min(1, (now - t0) / ms), i = u * (P.length - 1), p = at(i), q = at(i + 10), dt = last ? Math.min(100, now - last) : 16; last = now;
    if (meters(p, q) > 20) dir += turn(dir, head(p, q)) * (1 - Math.exp(-dt / 700)); map.jumpTo({ center: [p[1], p[0]], zoom: 15.2, pitch: 66, bearing: dir }); showMe(map, [p[1], p[0]]); tick(u);
    if (u < 1) fly = requestAnimationFrame(step); else { fly = 0; end(); }
  }; fly = requestAnimationFrame(step);
}

export function open(N, tip, { rid, esc, shut, go }) {
  const el = document.querySelector('#round'), c = tip.c, D = descents(N, c, shut), lift = lines(N, [{ k: 1, nodes: N.f[c.li][4] }]); let sel = 0, map = null;
  el.innerHTML = `<button class="x" data-r="close" aria-label="Schließen">×</button><h2>${esc(c.name)}</h2><p class="sub">Mit dem Lift hoch auf ${de(c.top)} m${D.length > 1 ? `, dann hast du ${D.length} Abfahrten zur Wahl` : ''}</p>
    <div class="mapbox" id="roundmap"><p class="mapfail">Karte wird geladen …</p></div><div id="roundinfo"></div>`;
  const F = (k, v, x) => `<div><small>${k}</small><b class="num">${v}</b>${x ? `<small>${x}</small>` : ''}</div>`;
  const info = () => { const d = D[sel], box = el.querySelector('#roundinfo'); if (!d) { box.innerHTML = '<p class="hint">Für diese Runde fehlen Pisten in den Kartendaten.</p>'; return; } const o = d.own;
    box.innerHTML = `<button class="btn p" data-r="fly">▶ Abfahrt ansehen</button>${D.length > 1 ? `<div class="mapchips strip" role="group" aria-label="Abfahrt wählen">${D.map((x, i) => `<button class="chip" data-r="${i}" aria-pressed="${i === sel}"><i class="dot" style="background:${CC[x.diff] || '#7b8794'}"></i>${esc(x.title)}</button>`).join('')}</div>` : ''}
      <h3>${esc(d.title)}${d.diff ? ` <i class="tag t-${d.diff}">${NAMES[d.diff]}</i>` : ''}</h3><p>${cap(steepText(o.avg, o.max))} und ${bendText(o.bend)}.</p>
      <div class="facts" style="margin:10px 0">${F('Länge der Piste', (o.len / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' km')}${F('Höhenmeter', de(o.drop))}${F('Im Schnitt', de(o.avg) + '°', de(Math.tan(o.avg * rad) * 100) + ' % Gefälle')}${F('Steilste 100 m', de(o.max) + '°', de(Math.tan(o.max * rad) * 100) + ' % Gefälle')}</div>
      <p class="sub" style="font-size:14px;margin-bottom:4px">${d.full ? 'Höhenprofil von der Bergstation bis zur Talstation' : 'Höhenprofil dieser Piste'}</p>${profile(d.way)}
      <div class="btns"><button class="btn" data-r="go">Zu diesem Lift navigieren</button></div><p class="sub" style="font-size:13.5px;margin-top:10px">Berechnet aus Kartendaten und Geländehöhe. Wie breit die Piste ist, ob es Buckel gibt und ob sie offen ist, siehst du erst vor Ort.</p>`; };
  const draw = () => { if (alive(map) && D[sel]) { showMe(map, null); showWay(map, lines(N, D[sel].steps), { extra: lift, face: true }); } };
  const label = t => { const b = el.querySelector('[data-r=fly]'); if (b) b.textContent = t; }, halt = back => { if (!fly && !back) return; stop(); label('▶ Abfahrt ansehen'); const n = el.querySelector('#pnow'); if (n) n.toggleAttribute('hidden', true); if (back) draw(); };
  info(); if (!el.open) el.showModal(); el.scrollTop = 0;
  // Nur eine 3D-Karte zugleich: Der Blick ins Skigebiet macht Pause und kommt beim Schließen wieder
  const back = lookFree(), build = async () => { const box = el.querySelector('#roundmap'); try { const A = await loadArea(rid); if (!box.isConnected || !el.open) return; box.innerHTML = ''; const [lat, lon] = N.n[N.f[c.li][4][1]], m = await openMap(box, { center: [lon, lat], zoom: 13, pitch: 50, embed: true }, build); if (!m) return; if (!el.open || !box.isConnected) { closeMaps(box); return; } map = m; m._stop = stop; showRuns(m, A); draw(); m.on('dragstart', () => halt()); } catch (x) { console.warn(x); if (box.isConnected) fail(box, x, build); } }; build();
  el.onclick = e => { const r = e.target === el ? 'close' : e.target.closest('[data-r]')?.dataset.r; if (r == null) return;
    if (r === 'close') el.close(); else if (r === 'go') { el.close(); go(c); }
    else if (r === 'fly') { if (fly) return halt(true); if (!alive(map)) return label('Karte lädt noch …'); label('■ Anhalten'); el.querySelector('#roundmap').scrollIntoView({ block: 'nearest' }); const n = el.querySelector('#pnow'); n.toggleAttribute('hidden', false); flight(map, D[sel].way, u => { n.setAttribute('x1', u * 320); n.setAttribute('x2', u * 320); }, () => halt(true)); }
    else { halt(); sel = +r; info(); draw(); } };
  el.onclose = () => { stop(); closeMaps(el); el.innerHTML = ''; map = null; back?.(); };
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Sonnenhänge: Sonnenstand plus Geländemodell. Rechnet aus, welche Hänge zu einer Uhrzeit Sonne haben (mit Bergschatten).
const rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
export const DEM = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';

// Sonnenstand (Näherung, Fehler unter 0,5 Grad): Höhe und Richtung (0 = Nord, 90 = Ost) in Radiant
export function sunPos(t, lat, lon) {
  const d = t / 864e5 - 10957.5, g = rad(357.529 + .98560028 * d), q = 280.459 + .98564736 * d, L = rad(q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)), e = rad(23.439 - 3.6e-7 * d);
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), H = rad((18.697374558 + 24.06570982441908 * d) * 15 + lon) - ra, la = rad(lat);
  return { alt: Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)), az: (Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H)) + 2 * Math.PI) % (2 * Math.PI) };
}
export const at = (date, min) => new Date(`${date}T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`).getTime();

const mx = lon => (lon + 180) / 360, my = lat => (1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2, lonOf = x => x * 360 - 180, latOf = y => deg(Math.atan(Math.sinh(Math.PI * (1 - 2 * y))));
async function tile(z, x, y) {
  const r = await fetch(DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (!r.ok) throw new Error('Höhendaten fehlen');
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = b.width; c.height = b.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const p = g.getImageData(0, 0, b.width, b.height).data, h = new Float32Array(b.width * b.height);
  for (let i = 0; i < h.length; i++) h[i] = p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768;
  return { x, y, n: b.width, h };
}

const cache = new Map();
// box = [West, Süd, Ost, Nord]. Lädt das Gelände mit 9 km Rand, denn auch Nachbarberge werfen Schatten.
export function terrain(box) {
  const key = box.join(); if (cache.has(key)) return cache.get(key);
  const p = load(box).catch(e => { cache.delete(key); throw e; }); cache.set(key, p); if (cache.size > 3) cache.delete(cache.keys().next().value); return p;
}
async function load(box) {
  const lat = (box[1] + box[3]) / 2, pad = 9 / 111.2, padX = pad / Math.cos(rad(lat));
  const W = [box[0] - padX, box[1] - pad, box[2] + padX, box[3] + pad], span = z => { const k = 2 ** z; return [Math.floor(mx(W[0]) * k), Math.floor(my(W[3]) * k), Math.floor(mx(W[2]) * k), Math.floor(my(W[1]) * k)]; };
  let z = 11, s = span(11); if ((s[2] - s[0] + 1) * (s[3] - s[1] + 1) > 9) { z = 10; s = span(10); }
  const jobs = []; for (let y = s[1]; y <= s[3]; y++) for (let x = s[0]; x <= s[2]; x++) jobs.push(tile(z, x, y));
  const T = await Promise.all(jobs), n = T[0].n, cols = s[2] - s[0] + 1, w = cols * n, hh = (s[3] - s[1] + 1) * n, H = new Float32Array(w * hh); let max = -1e9;
  for (const t of T) for (let r = 0; r < n; r++) H.set(t.h.subarray(r * n, r * n + n), ((t.y - s[1]) * n + r) * w + (t.x - s[0]) * n);
  for (const v of H) if (v > max) max = v;
  const k = 2 ** z * n, m = 40075016.7 * Math.cos(rad(lat)) / k; // Meter je Bildpunkt
  const px = lon => mx(lon) * k - s[0] * n, py = la => my(la) * k - s[1] * n;
  // Ausschnitt fürs Bild: höchstens 520 Punkte Kantenlänge
  const x0 = px(box[0]), x1 = px(box[2]), y0 = py(box[3]), y1 = py(box[1]), step = Math.max(1, Math.max(x1 - x0, y1 - y0) / 520), cw = Math.max(2, Math.round((x1 - x0) / step)), ch = Math.max(2, Math.round((y1 - y0) / step));
  return { H, w, h: hh, m, max, px, py, x0, y0, step, cw, ch, box, lat, lon: (box[0] + box[2]) / 2, corners: [[box[0], box[3]], [box[2], box[3]], [box[2], box[1]], [box[0], box[1]]] };
}
// Sonne an einem Punkt des Geländes: 0 = Schatten, sonst 0..1 je nach Einfallswinkel
function lit(T, x, y, S) {
  const { H, w, h, m } = T, xi = x | 0, yi = y | 0; if (xi < 1 || yi < 1 || xi >= w - 1 || yi >= h - 1 || S.alt <= .01) return 0;
  const i = yi * w + xi, gx = (H[i + 1] - H[i - 1]) / (2 * m), gy = (H[i + w] - H[i - w]) / (2 * m); // Gefälle nach Ost und Süd
  const inc = (-gx * S.sx - gy * S.sy + S.tan) * S.cos / Math.sqrt(1 + gx * gx + gy * gy); if (inc <= 0) return 0;
  const z = H[i] + 3; let d = 2; // Strahl Richtung Sonne: liegt ein Berg dazwischen?
  for (let c = 0; c < 70; c++) {
    const X = (x + S.sx * d) | 0, Y = (y + S.sy * d) | 0; if (X < 0 || Y < 0 || X >= w || Y >= h) break;
    const ray = z + d * m * S.tan; if (ray > T.max) break; if (H[Y * w + X] > ray) return 0;
    d += Math.max(1, d * .07);
  }
  return Math.min(1, inc);
}
const vec = (T, t) => { const p = sunPos(t, T.lat, T.lon); return { ...p, sx: Math.sin(p.az), sy: -Math.cos(p.az), tan: Math.tan(p.alt), cos: Math.cos(p.alt) }; };
export const sunAt = (T, t) => { const S = vec(T, t); return (lat, lon) => lit(T, T.px(lon), T.py(lat), S); };

// Bild für die Karte: warm = Sonne, dunkelblau = Schatten
export function shade(T, t, canvas = document.createElement('canvas')) {
  const S = vec(T, t); canvas.width = T.cw; canvas.height = T.ch; const g = canvas.getContext('2d'), im = g.createImageData(T.cw, T.ch), d = im.data;
  for (let y = 0, i = 0; y < T.ch; y++) for (let x = 0; x < T.cw; x++, i += 4) {
    const v = lit(T, T.x0 + (x + .5) * T.step, T.y0 + (y + .5) * T.step, S);
    // Rand weich auslaufen lassen, sonst sieht man eine harte Kante
    const e = Math.min(1, Math.min(x, y, T.cw - 1 - x, T.ch - 1 - y) / 24);
    if (v > 0) { d[i] = 255; d[i + 1] = 176; d[i + 2] = 32; d[i + 3] = (50 + 95 * v) * e; } else { d[i] = 14; d[i + 1] = 38; d[i + 2] = 74; d[i + 3] = 120 * e; }
  }
  g.putImageData(im, 0, 0); return canvas;
}
// Pisten in Sonnen- und Schattenstücke teilen. L = [{ name, d, c: [[lon, lat]] }]. Liefert Linien und Anteil je Piste.
export function splitRuns(T, t, L) {
  const f = sunAt(T, t), out = [], by = new Map(); let all = 0, sun = 0;
  for (const r of L) {
    let cur = null, s0 = -1;
    for (let i = 1; i < r.c.length; i++) {
      const [ax, ay] = r.c[i - 1], [bx, by_] = r.c[i], len = Math.hypot((bx - ax) * Math.cos(rad(ay)), by_ - ay) * 111195, n = Math.max(1, Math.round(len / 70));
      for (let k = 0; k < n; k++) {
        const a = [ax + (bx - ax) * k / n, ay + (by_ - ay) * k / n], b = [ax + (bx - ax) * (k + 1) / n, ay + (by_ - ay) * (k + 1) / n], s = f((a[1] + b[1]) / 2, (a[0] + b[0]) / 2) > .02 ? 1 : 0, l = len / n;
        all += l; if (s) sun += l; if (r.name) { const q = by.get(r.name) || { name: r.name, d: r.d, len: 0, sun: 0 }; q.len += l; if (s) q.sun += l; by.set(r.name, q); }
        if (s !== s0) { if (cur) out.push(cur); cur = { s, c: [a] }; s0 = s; } cur.c.push(b);
      }
    }
    if (cur) out.push(cur);
  }
  return { lines: out, share: all ? sun / all : 0, runs: [...by.values()] };
}

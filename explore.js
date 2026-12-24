// Karten-Tab, Blick ins Skigebiet (mit Sonnen-Zeitleiste) und Seite für jedes Alpengebiet
import { loadAreas, loadArea, searchAreas, areaWeather, asResort, DIFF } from './alps.js';
import { createMap, forget, alive, setAreas, liveRuns, showRuns, sunLayer, bounds, showMe } from './mapview.js';
import { sunPos, at } from './sun.js';
import { snowCast } from './snow.js';
import { scoreDay, h, sightIndex } from './score.js';
import { fmt, cap } from './core.js';
import { get, store, searchPlace } from './api.js';
import { CAMS } from './cams.js';

let X; export const setup = c => { X = c; }; // X: { esc, S, W, LI, score(id, date), hm, foot, dates }
const $ = (s, r = document) => r.querySelector(s), clock = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const maps = new Set(); // offene Karten: beim Verlassen schließen, sonst geht dem iPhone der Grafikspeicher aus
export function closeMaps(root) { for (const m of maps) if (!root || !root.isConnected || root.contains(m.getContainer())) { m._stop?.(); m.remove(); maps.delete(m); } }
// Zeit zählt nur, solange die App zu sehen ist (im Hintergrund lädt keine Karte)
const seen = ms => new Promise(ok => { let t = 0; const i = setInterval(() => { if (!document.hidden && (t += 500) >= ms) { clearInterval(i); ok(); } }, 500); });
// Öffnet eine Karte. Hängt sie, folgt ein zweiter Versuch, danach ein Fehler. again: baut die Karte neu auf, wenn das iPhone ihr den Grafikspeicher wegnimmt
export async function openMap(el, o, again) {
  let err;
  for (let n = 0; n < 2; n++) {
    let off = false, raw = null; if (n) el.innerHTML = '';
    try {
      const m = await Promise.race([createMap(el, { ...o, off: () => off, made: x => { raw = x; } }), seen(9000).then(() => { throw new Error('Zeit abgelaufen'); })]);
      if (!m) return null; maps.add(m); guard(el, m, again); return m;
    } catch (e) { off = true; err = e; forget(); console.warn('Karte:', e); try { raw?.remove(); } catch { /* war nie fertig */ } if (!el.isConnected) return null; }
  }
  throw err;
}
function guard(el, m, again) {
  const note = (t, b) => { if (!alive(m) || !el.isConnected || $('.mapnote', el)) return; const d = document.createElement('div'); d.className = 'mapnote'; d.innerHTML = `<p>${t}</p>${again ? `<button class="btn sm">${b}</button>` : ''}`; if (again) d.querySelector('button').onclick = e => { e.stopPropagation(); redo(); }; el.append(d); };
  const redo = () => { if (!alive(m)) return; m._stop?.(); maps.delete(m); m.remove(); if (el.isConnected) again(); };
  m.on('error', e => { if (/Worker failed/.test(e.error?.message) && again && !(Date.now() - guard.last < 20000)) { guard.last = Date.now(); forget(); redo(); } });
  let ready = false; m.once('idle', () => { ready = true; $('.mapnote', el)?.remove(); });
  seen(14000).then(() => { if (!ready) note('Die Karte lädt sehr langsam.', 'Neu laden'); });
  m.on('webglcontextlost', () => seen(1500).then(() => { if (!alive(m) || !m.getCanvas().getContext('webgl2')?.isContextLost()) return; if (again && !(Date.now() - guard.last < 60000)) { guard.last = Date.now(); redo(); } else note('Dem Handy ist der Speicher für die Karte ausgegangen.', 'Neu laden'); }));
}
const whenSeen = (el, f) => { const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { o.disconnect(); f(); } }, { rootMargin: '250px' }); o.observe(el); };
export const fail = (el, e, again) => { el.innerHTML = `<div class="mapfail"><p class="sub">Die Karte lädt gerade nicht. Prüf deine Verbindung.</p>${again ? '<button class="btn sm">Nochmal versuchen</button>' : ''}<p class="sub" style="font-size:13px">Grund: ${X.esc(String(e?.message || e || 'unbekannt').slice(0, 140))}</p></div>`; if (again) $('button', el).onclick = x => { x.stopPropagation(); again(); }; };
const DOT = { b: 'easy', r: 'intermediate', s: 'advanced', x: 'route', u: 'route' };

// Blick ins Skigebiet: 3D-Ausschnitt, Eckdaten, Sonne je Uhrzeit
export const lookFree = () => { const el = $('#look'), b = el && $('.mapbox', el); if (b && [...maps].some(m => b.contains(m.getContainer()))) { closeMaps(b); b.innerHTML = '<p class="sub mapfail">Karte wird geladen …</p>'; return () => { if (el.isConnected) whenSeen(el, () => lookInit(el, el.dataset.id)); }; } };
export function lookCard(id) {
  setTimeout(() => { const el = $('#look'); if (el?.dataset.id === id) whenSeen(el, () => lookInit(el, id)); });
  return `<h3 id="blick">Blick ins Skigebiet</h3><div class="card look" id="look" data-id="${X.esc(id)}"><div class="mapbox"><p class="sub mapfail">Karte wird geladen …</p></div><div class="lookinfo"></div></div>`;
}
async function lookInit(el, id) {
  const box = $('.mapbox', el), info = $('.lookinfo', el); let A, F, map;
  try { [A, F] = await Promise.all([loadAreas(), loadArea(id)]); if (!el.isConnected) return; box.innerHTML = ''; map = await openMap(box, { box: A.by[id].box, embed: true, pitch: 50 }, () => lookInit(el, id)); } catch (e) { console.warn(e); if (el.isConnected) fail(box, e, () => lookInit(el, id)); return; }
  if (!map) return; const a = A.by[id]; showRuns(map, F);
  const parks = [...new Set(F.parks.map(p => p.name))];
  info.innerHTML = `<div class="seg" role="group" aria-label="Ansicht"><button data-look="runs" aria-pressed="true">Pisten</button><button data-look="sun" aria-pressed="false">Sonnenhänge</button></div>
    <div class="sunbox" hidden><div class="sunhead"><b class="num" id="sunT"></b><button data-look="play" aria-label="Tag abspielen">▶ Tag abspielen</button></div>
      <input type="range" id="sunR" step="15" aria-label="Uhrzeit"><p id="sunTxt"></p></div>
    <ul class="kit"><li><span>Pisten</span><b>Rund ${a.tot} km: ${Math.round(a.km.blau)} blau, ${Math.round(a.km.rot)} rot, ${Math.round(a.km.schwarz)} schwarz</b></li><li><span>Höhe</span><b>${a.lo.toLocaleString('de-DE')} bis ${a.hi.toLocaleString('de-DE')} m</b></li><li><span>Anlagen</span><b>${a.lifts} Lifte und Bahnen</b></li>
    ${parks.length ? `<li><span>Snowpark</span><b>${F.parks.filter((p, i) => F.parks.findIndex(q => q.name === p.name) === i).slice(0, 5).map(p => `<button class="lnk" data-fly="${p.lon},${p.lat}">${X.esc(p.name)}</button>`).join(', ')}</b></li>` : ''}</ul>
    <div class="btns"><button class="btn" data-big="${X.esc(id)}">Auf der großen Karte ansehen</button></div>`;
  let sun, timer; const day = X.S.date;
  // Regler von Sonnenaufgang bis Untergang, höchstens 8 bis 17 Uhr
  const up = m => sunPos(at(day, m), a.lat, a.lon).alt > .015; let from = 480, to = 1020; while (from < 720 && !up(from)) from += 15; while (to > 720 && !up(to)) to -= 15;
  const R = $('#sunR', el); R.min = from; R.max = to; R.value = Math.max(from, 600);
  const draw = () => {
    const m = +R.value, r = sun.show(day, m), hours = hoursOf(id, day), hr = hours?.find(x => x[0] === Math.ceil((m + 1) / 60)), good = r.runs.filter(x => x.len > 600 && x.sun / x.len > .6).sort((x, y) => y.sun - x.sun).slice(0, 3);
    $('#sunT', el).textContent = clock(m) + ' Uhr';
    $('#sunTxt', el).innerHTML = `<b class="hi">${Math.round(r.share * 100)} % der Pisten</b> liegen dann auf der Sonnenseite.${good.length ? ` Am längsten in der Sonne: ${good.map(x => `<i class="dot d-${DOT[x.d]}"></i>${X.esc(x.name)}`).join(', ')}.` : ''}
      <br><span class="sub">${hr ? (hr[3] >= 40 ? 'Laut Prognose scheint um diese Zeit die Sonne.' : hr[3] >= 15 ? 'Laut Prognose kommt die Sonne um diese Zeit nur zeitweise durch.' : 'Laut Prognose ist es um diese Zeit aber eher bewölkt.') : 'Gilt bei klarem Himmel.'} Berechnet aus Sonnenstand und Gelände am ${fmt(day, { day: 'numeric', month: 'long' })}, ohne Wald und Gebäude.</span>`;
  };
  const stop = () => { clearInterval(timer); timer = 0; const b = $('[data-look=play]', el); if (b) b.textContent = '▶ Tag abspielen'; }; map._stop = stop;
  let raf; R.oninput = () => { stop(); cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !alive(map)) return; const { look, fly } = b.dataset;
    if (fly) { map.flyTo({ center: fly.split(',').map(Number), zoom: 14.2, pitch: 60, duration: 1600 }); box.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    if (look === 'runs' || look === 'sun') {
      el.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('.sunbox', el).hidden = look === 'runs';
      if (look === 'runs') { stop(); sun?.hide(); return; }
      if (!sun) { $('#sunTxt', el).textContent = 'Gelände wird geladen …'; try { sun = await sunLayer(map, a.box, F); } catch { $('#sunTxt', el).textContent = 'Das Gelände lädt gerade nicht. Prüf deine Verbindung.'; return; } }
      if (sun && $('[data-look=sun]', el).getAttribute('aria-pressed') === 'true') draw();
    }
    if (look === 'play' && sun) { if (timer) return stop(); b.textContent = '❚❚ Anhalten'; if (+R.value >= +R.max) R.value = R.min; timer = setInterval(() => { if (!el.isConnected || +R.value >= +R.max) return stop(); R.value = +R.value + 15; draw(); }, 260); }
  });
}
const hoursOf = (id, day) => (X.W()?.by[id]?.[day] || store.get('aw:' + id)?.days?.[day])?.hours;

// ---- Karten-Tab ----
let cam = null, pick = null, live = null;
export const repaint = () => { if (live && alive(live.map)) live.go(); };
export async function mapTab(root, focus) {
  if (focus) { pick = focus; cam = null; }
  root.innerHTML = `<div class="maptop"><input type="search" id="mq" placeholder="Skigebiet in den Alpen suchen" autocomplete="off" aria-label="Skigebiet suchen"><div id="mhits"></div>
    <div class="mapchips"><label class="chip"><select id="mday" aria-label="Tag">${X.dates().map(d => `<option value="${d}" ${d === X.S.date ? 'selected' : ''}>${fmt(d, { weekday: 'short', day: 'numeric', month: 'numeric' })}</option>`).join('')}</select></label><button class="chip" data-map="3d">3D</button><button class="chip" data-map="me" aria-label="Mein Standort">📍</button></div></div>
    <div id="bigmap"><p class="sub mapfail">Karte wird geladen …</p></div><div id="msheet" hidden></div>`;
  const el = $('#bigmap', root), sheet = $('#msheet', root); let A, map;
  try { A = await loadAreas(); if (!el.isConnected) return; el.innerHTML = ''; const f = pick && A.by[pick]; map = await openMap(el, cam || (f && focus ? { box: f.box, pitch: 50 } : { box: [10, 46.6, 13.4, 48] }), () => mapTab(root)); } catch (e) { console.warn(e); cam = null; if (el.isConnected) fail(el, e, () => mapTab(root)); return; }
  if (!map) return;
  map._stop = () => { const c = map.getCenter(); cam = { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }; };
  const paint = () => setAreas(map, A, id => X.score(id, X.S.date)); paint(); liveRuns(map, A); live = { map, go: () => { paint(); if (pick && !sheet.hidden) open(pick); } };
  const open = async (id, fly) => {
    pick = id; const a = A.by[id]; if (fly) map.fitBounds(bounds(a.box), { padding: { top: 130, bottom: 230, left: 24, right: 24 }, pitch: 50, duration: 1800 });
    sheet.hidden = false; sheet.innerHTML = sheetHtml(a); 
    try { const { d, s } = await dayFor(a); if (pick === id && sheet.isConnected) sheet.innerHTML = sheetHtml(a, d, s); } catch { const w = $('.swx', sheet); if (pick === id && w && X.W()) w.textContent = 'Wetter gerade nicht erreichbar.'; }
  };
  map.on('click', e => {
    const p = e.point, box = [[p.x - 12, p.y - 12], [p.x + 12, p.y + 12]], q = ls => map.queryRenderedFeatures(box, { layers: ls })[0];
    const a = q(['areas']); if (a && map.getZoom() < 13) return open(a.properties.id, map.getZoom() < 10.5);
    const r = q(['pistes', 'lifts', 'parks']);
    if (r) { const x = r.properties, what = x.k === 'p' ? `Piste ${x.n || 'ohne Namen'}${DIFF[x.d] ? ', ' + DIFF[x.d] : ''}` : x.k === 'l' ? `Lift ${x.n || 'ohne Namen'}` : x.n; const t = $('#mtip', root) || el.insertAdjacentElement('afterend', Object.assign(document.createElement('div'), { id: 'mtip' })); t.textContent = what; t.hidden = false; clearTimeout(t.t); t.t = setTimeout(() => { t.hidden = true; }, 3500); return; }
    sheet.hidden = true; pick = null;
  });
  const q = $('#mq', root), hits = $('#mhits', root);
  const hit = (a, t) => `<button data-hit="${a.id}"><b>${X.esc(a.name)}</b><small>${X.esc(t)}${X.esc(a.region)} · ${a.tot} km</small></button>`; let wait, no = 0;
  q.oninput = () => {
    const t = q.value.trim(), L = searchAreas(A, t), n = ++no, own = L.map(x => hit(x.a, x.via && x.via !== x.a.name ? x.via + ' · ' : '')).join(''); hits.innerHTML = own; clearTimeout(wait); if (t.length < 3 || L.length > 3) return;
    // Wenige Treffer: Ort suchen und die Skigebiete in der Nähe zeigen (z. B. Gerlos, Davos)
    wait = setTimeout(async () => {
      let near = ''; try { const P = (await searchPlace(t)).slice(0, 2), seen = new Set(L.map(x => x.a.id)), km = (a, p) => Math.hypot(Math.max(a.box[0] - p.lon, 0, p.lon - a.box[2]) * 76, Math.max(a.box[1] - p.lat, 0, p.lat - a.box[3]) * 111);
        near = P.flatMap(p => A.map(a => ({ a, p, d: km(a, p) })).filter(x => x.d < 12).sort((x, y) => x.d - y.d || y.a.tot - x.a.tot).slice(0, 5)).filter(x => !seen.has(x.a.id) && seen.add(x.a.id)).slice(0, 6).map(x => hit(x.a, x.d < 1 ? `bei ${x.p.name} · ` : `${Math.round(x.d)} km von ${x.p.name} · `)).join(''); } catch { /* Ortssuche nicht erreichbar */ }
      if (n === no && hits.isConnected) hits.innerHTML = own + near || '<p class="sub">Nichts gefunden. Die Karte kennt Gebiete in den Alpen ab etwa 1,5 km Piste.</p>';
    }, 350);
  };
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const { hit, map: m } = b.dataset;
    if (hit) { q.value = ''; hits.innerHTML = ''; q.blur(); open(hit, true); }
    if (m === 'close') { sheet.hidden = true; pick = null; }
    if (m === '3d') map.easeTo({ pitch: map.getPitch() > 20 ? 0 : 60, bearing: 0, duration: 700 });
    if (m === 'me') navigator.geolocation?.getCurrentPosition(p => { if (!alive(map)) return; const c = [p.coords.longitude, p.coords.latitude]; showMe(map, c); map.flyTo({ center: c, zoom: 12.5 }); }, () => { b.textContent = 'Standort nicht erlaubt'; }, { enableHighAccuracy: true, timeout: 12000 });
  };
  $('#mday', root).onchange = e => { X.S.date = e.target.value; paint(); if (pick) open(pick); };
  if (pick && A.by[pick]) open(pick);
}
async function dayFor(a) {
  const day = X.S.date;
  if (a.own) { const d = X.W()?.by[a.id][day]; if (!d) throw new Error('Wetter fehlt noch'); return { d, s: { score: X.score(a.id, day), parts: { sight: sightIndex(d) } } }; }
  const [w, F] = await Promise.all([areaWeather(a), loadArea(a.id).catch(() => null)]), d = w.days[day]; if (!d) throw new Error('kein Wetter');
  return { d, w, F, s: scoreDay(asResort(a, F?.runs), d, day, X.S.pref, null, null) };
}
const cls = s => s >= 65 ? 'g' : s >= 45 ? 'm' : 'b', sight = v => v >= 70 ? 'gute Sicht' : v >= 45 ? 'mittlere Sicht' : 'schlechte Sicht';
function sheetHtml(a, d, s) {
  return `<button class="x" data-map="close" aria-label="Schließen">×</button><div class="shead"><div><b class="sname">${X.esc(a.name)}</b><small>${X.esc(a.region)} · ${a.tot} km · ${a.lo.toLocaleString('de-DE')} bis ${a.hi.toLocaleString('de-DE')} m</small></div>${s ? `<span class="num s ${cls(s.score)}">${s.score}</span>` : ''}</div>
    <p class="swx">${d ? `<b>${fmt(X.S.date, { weekday: 'short', day: 'numeric', month: 'numeric' })}:</b> ${h(d.sun)} Std. Sonne, ${Math.round(d.temp)} Grad, ${Math.round(d.fresh)} cm neu, ${sight(s.parts.sight)}, Böen ${d.gust} km/h` : 'Wetter wird geladen …'}</p><button class="btn p sm" data-open="${a.own ? a.id : 'g-' + a.id}">Wetter und Gebiet ansehen</button>`;
}

// ---- Seite für Gebiete ohne eigene Empfehlung ----
const mapUrl = a => `https://maps.apple.com/?daddr=${a.lat},${a.lon}&dirflg=d`;
async function drive(a) { // Fahrzeit bis zur tiefsten Liftstation wäre genauer; hier reicht der nächste Straßenpunkt
  const s = X.S.start, key = `gd:${a.id}:${s.lat},${s.lon}`, c = store.get(key); if (c) return c;
  const m = Math.round((await get(`https://router.project-osrm.org/table/v1/driving/${s.lon},${s.lat};${a.lon},${a.lat}?sources=0&annotations=duration`)).durations[0][1] / 60); store.set(key, m); return m;
}
export async function areaPage(el, id) {
  const { esc, S } = X; el.innerHTML = '<button class="back" data-act="back">‹ Zurück</button><p class="load">Skigebiet wird geladen …</p>'; let a, r;
  try { a = (await loadAreas()).by[id]; if (!a) throw 0; r = await dayFor(a); } catch { if (location.hash === '#g-' + id) el.innerHTML = `<button class="back" data-act="back">‹ Zurück</button><p class="load">${a ? 'Für diesen Tag lädt das Wetter gerade nicht.' : 'Dieses Skigebiet kennt die App nicht.'}</p>`; return; }
  if (location.hash !== '#g-' + id) return;
  const { d, s, w } = r, c = snowCast(d, S.pref), D = Object.keys(w.days).filter(x => X.dates().includes(x)), fact = (k, v, x = '') => `<div><small>${k}</small><b class="num">${v}</b><small>${x}</small></div>`, res = asResort(a, r.F?.runs);
  el.innerHTML = `<button class="back" data-act="back">‹ Zurück</button><h1>${esc(a.name)}</h1><p class="sub">${fmt(S.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${esc(a.region)}</p>
    <label for="gday">Welcher Tag?</label><select id="gday">${D.map(x => `<option value="${x}" ${x === S.date ? 'selected' : ''}>${fmt(x, { weekday: 'long', day: 'numeric', month: 'long' })}</option>`).join('')}</select>
    <div class="hero"><div class="top"><div><small>So gut passt der Tag</small><h2>${esc(cap(c.main.t))}</h2><small id="gdrive">${cap(sight(s.parts.sight))}</small></div><div class="score num">${s.score}<small>von 100</small></div></div></div>
    <h3>Am Berg auf ${w.z.toLocaleString('de-DE')} m</h3><div class="facts">${fact('Sonne', h(d.sun) + ' Std.', 'zwischen 9 und 16 Uhr')}${fact('Neuschnee', Math.round(d.fresh) + ' cm', 'in 72 Std. bis 9 Uhr')}${fact('Temperatur', Math.round(d.temp) + ' °C', `gefühlt ${Math.round(s.feels)} °C, Tal ${Math.round(d.vTemp)} °C`)}${fact('Wind', d.gust + ' km/h', 'stärkste Böe')}${w.depth != null ? fact('Schneehöhe Berg', 'ca. ' + w.depth + ' cm', 'grob, aus dem Wettermodell') : ''}</div>
    ${lookCard(id)}
    <h3>Tagesverlauf</h3><div class="card scroll"><table><tr><th>Uhr</th><th>Grad</th><th>Sonne</th><th>Wolken</th><th>Schnee</th><th>Böen</th></tr>${d.hours.map(x => `<tr><td>${x[0]}</td><td>${x[1]}°</td><td>${x[3]} Min.</td><td>${x[5]} %</td><td>${x[4] ? x[4].toLocaleString('de-DE') + ' cm' : '–'}</td><td>${x[2]}</td></tr>`).join('')}</table></div>
    <h3>Nächste Tage</h3><div class="card scroll"><table><tr><th>Tag</th><th>Grad</th><th>Sonne</th><th>Schnee</th><th>Böen</th><th>Punkte</th></tr>${D.slice(0, 10).map(x => { const y = w.days[x]; return `<tr class="${x === S.date ? 'on' : ''}"><td>${fmt(x, { weekday: 'short', day: 'numeric' })}</td><td>${Math.round(y.temp)}°</td><td>${h(y.sun)} h</td><td>${Math.round(y.snowDay)} cm</td><td>${y.gust}</td><td>${scoreDay(res, y, x, S.pref, null, null).score}</td></tr>`; }).join('')}</table></div>
    <div class="btns"><a class="btn p" href="${mapUrl(a)}">Route in Karten öffnen</a>${a.web ? `<a class="btn" href="${esc(a.web)}" target="_blank" rel="noopener">Webcams, Lifte und Preise beim Skigebiet</a>` : ''}</div>
    <p class="sub" style="font-size:13.5px;margin-top:12px">Dieses Gebiet kommt aus der Alpenkarte. Offene Lifte, Tickets und Navi gibt es bisher nur bei den ${X.count} Gebieten mit Empfehlung. Lawinenlage: <a href="https://avalanche.report/">avalanche.report</a> oder der Warndienst des Landes.</p>${X.foot()}`;
  $('#gday').onchange = e => { S.date = e.target.value; closeMaps(el); areaPage(el, id); };
  drive(a).then(m => { const x = $('#gdrive'); if (x && m) x.textContent = `Etwa ${X.hm(m)} Fahrt ab ${S.start.name} · ${sight(s.parts.sight)}`; }).catch(() => {});
}
export const camLink = id => CAMS[id] ? `<a class="btn" href="${CAMS[id]}" target="_blank" rel="noopener">Webcams: Wie sieht es gerade oben aus?</a>` : '';

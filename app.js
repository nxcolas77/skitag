import { RESORTS } from './resorts.js';
import { PREFS, verdict, h } from './score.js';
import { dt, fmt, range, ahead, cap, dayScore, rankAll } from './core.js';
import * as push from './push.js';
import { LOGO } from './logo.js';
import { departure, outfit, station, snowCast, SETUP } from './plan.js';
import { liftStart } from './hours.js';
import { closedFeatures } from './status.js';
import { recommend, parkTips } from './tips.js';
import { loadNet, nearest, allPlaces, carNodes, route as findRoute, stepText, sketch, meters } from './route.js';
import { MIX, loadParkWeather, loadParkDrive, rankParks, featText, stars, SOURCE } from './parkview.js';
import * as explore from './explore.js';
import * as rounds from './rounds.js';
import * as goski from './goski.js';
import * as profil from './profil.js';
import { showWay, showRuns, showMe, alive } from './mapview.js';
import { loadArea, modelDepth } from './alps.js';
import { NIGHT, nightOn, unsure, nightRate, dayText as nightDays } from './night.js';
import { TICKETS, PASSES, CHECKED, SEASON, euro, ticketShort } from './tickets.js';
import { store, iso, addDays, loadWeather, loadAvalanche, loadDrive, loadLifts, latestDanger, dangerFor, searchPlace } from './api.js';

const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const S = {
  pref: store.get('pref', 'piste'), days: 1, date: null, all: false, mix: store.get('mix', 'all'), pall: false,
  start: store.get('start', { name: 'München', lat: 48.14, lon: 11.58 }),
  max1: store.get('max1', 150), maxN: store.get('maxN', 240), own: store.get('own', ''),
};
let TAB = 'home';
let W, AV = {}, LI = {}, DR, driveErr = false, PW = null, PD = null, parkErr = false, parkLoading = null;
const COLORS = { c1: '#092F46', c2: '#D6F2FF', c3: '#FF3838' };
function paint() { const c = { ...COLORS, ...store.get('colors', {}) }; for (const k in c) document.documentElement.style.setProperty('--' + k, c[k]); }
paint();
const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Std.`;
const cls = s => s >= 65 ? 'g' : s >= 45 ? 'm' : 'b';
const dates = () => { const t = iso(new Date()); return W ? Object.keys(W.by[RESORTS[0].id]).filter(d => d >= t) : Array.from({ length: 16 }, (_, i) => addDays(t, i)); };

const ctx = () => ({ W, AV, LI, DR });
const sc = (r, x, d, pref) => dayScore(ctx(), r, x, d, pref);
const rank = (date, n, pref = S.pref) => rankAll(ctx(), date, n, pref, n > 1 ? S.maxN : S.max1);

// Merkt sich pro Kalendertag den Sieger, um Umschwünge zu zeigen
function change(top) {
  const key = ['hist', S.pref, S.date, S.days, S.start.name, S.days > 1 ? S.maxN : S.max1].join(':'), t = iso(new Date());
  const H = store.get(key, {}), last = Object.keys(H).filter(d => d < t).sort().pop();
  H[t] = { id: top.r.id, score: top.score }; store.set(key, H);
  if (!last) return '';
  const o = H[last], when = last === addDays(t, -1) ? 'Gestern' : 'Am ' + fmt(last, { day: 'numeric', month: 'long' }), name = RESORTS.find(r => r.id === o.id)?.name;
  if (o.id !== top.r.id) return `<p class="hint"><b>Neue Empfehlung.</b> ${when} lag noch ${esc(name)} mit ${o.score} Punkten vorn.</p>`;
  return `<p class="hint">Empfehlung unverändert. ${when}: ${o.score} Punkte, heute: ${top.score}.</p>`;
}
function trust(date) {
  const n = ahead(date);
  return n <= 2 ? 'Prognose recht sicher' : n <= 5 ? 'Prognose mittel sicher' : n <= 9 ? 'Prognose noch unsicher' : 'Nur ein grober Trend';
}

function home() {
  const D = dates(); if (!D.includes(S.date)) S.date = D[1] || D[0];
  const maxDays = Math.min(5, D.length - D.indexOf(S.date)); S.days = Math.min(S.days, maxDays);
  const sel = range(S.date, S.days), L = rank(S.date, S.days), top = L[0], max = S.days > 1 ? S.maxN : S.max1;
  let body;
  if (S.pref === 'park') body = parkBody(sel, max);
  else if (!top) body = `<p class="hint">Kein Skigebiet liegt innerhalb von ${hm(max)} ab ${esc(S.start.name)}. Tipp oben auf den Startort und erhöhe die Fahrzeit.</p>`;
  else {
    const v = verdict(S.pref, top.days), a = latestDanger(AV, top.r.id), list = L.slice(1, S.all ? 99 : 6);
    const bars = S.days === 1 ? top.days[0].d.hours.slice(1).map(x => [x[0] - 1, x[3] / 60 * 100]) : top.days.map(x => [fmt(x.date, { weekday: 'short' }), x.d.sun / 7 * 100]);
    body = `${top.score < 45 ? `<p class="hint"><b>Kein guter Tag dafür.</b> Das hier ist nur das Beste unter schwachen Optionen. Schau dir oben die Punkte der anderen Tage an.</p>` : ''}
    <button class="hero" data-open="${top.r.id}">
      <div class="top"><div><small>Deine beste Wahl</small><h2>${esc(top.r.name)}</h2><small>${top.drive ? hm(top.drive.min) + ' Fahrt · ' : ''}${esc(top.r.region)}</small></div>
      <div class="score num">${top.score}<small>von 100</small></div></div>
      ${v.plus.length ? `<p class="why">${hi(cap(v.plus.join(', ')))}.</p>` : ''}${v.minus.length ? `<p class="but">Aber: ${v.minus.join(', ')}.</p>` : ''}
      <p class="snowcast">❄ ${S.pref === 'powder' ? 'Tiefschnee' : 'Schnee'}: <b class="hi">${esc(snowCast(top.days[0].d, S.pref).main.t)}</b></p>
      ${S.pref === 'powder' && a ? `<p class="but">Lawinenstufe ${a.max}, Stand ${fmt(a.date, { day: 'numeric', month: 'numeric' })}</p>` : ''}
      <p class="but">${LI[top.r.id] ? 'Heute ' + liftText(LI[top.r.id]) : 'Offene Lifte unbekannt, bitte beim Skigebiet prüfen'}</p>
      <div class="hours" style="--n:${bars.length}" aria-label="Sonne im Tagesverlauf">${bars.map(b => `<div><i style="--p:${Math.round(b[1])}%"></i>${b[0]}</div>`).join('')}</div>
      <p class="note">${S.days === 1 ? 'Sonne je Stunde' : 'Sonne je Tag'} · ${trust(sel.at(-1))}</p>
    </button>${planCard(top)}${watchBar(top)}${shareBtn(`${fmt(S.date, { weekday: 'long', day: 'numeric', month: 'numeric' })}${S.days > 1 ? ` für ${S.days} Tage` : ''}: am besten ${top.r.name} (${top.score} von 100 Punkten${top.drive ? ', ' + hm(top.drive.min) + ' Fahrt ab ' + S.start.name : ''}).`, top.r.id)}${change(top)}${S.days === 1 ? nightHint() : ''}
    ${list.length ? `<h3>Alternativen</h3><div class="list">${list.map((x, i) => row(x, i + 2)).join('')}</div>` : ''}
    ${L.length > 6 ? `<button class="more" data-act="all">${S.all ? 'Weniger zeigen' : `Alle ${L.length} Gebiete zeigen`}</button>` : ''}`;
  }
  const scroll = $('.days')?.scrollLeft;
  $('#home').innerHTML = `<header><h1>${LOGO}</h1><button class="start" data-act="settings">ab ${esc(S.start.name)}, max. ${hm(max)}</button></header>
    <div class="seg" role="group" aria-label="Vorliebe">${Object.entries(PREFS).map(([k, p]) => `<button data-pref="${k}" aria-pressed="${k === S.pref}">${p.label}</button>`).join('')}</div>
    <div class="days" role="group" aria-label="Datum">${D.map(d => { const b = S.pref === 'park' && PW ? parkTop(d, max) : rank(d, 1)[0]; return `<button data-date="${d}" class="${sel.includes(d) ? 'in' : ''}" aria-pressed="${sel.includes(d)}" aria-label="${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, bestes Gebiet ${b?.score ?? 0} Punkte"><small>${fmt(d, { weekday: 'short' })}</small><b class="num">${dt(d).getDate()}</b><span class="best num ${cls(b?.score ?? 0)}">${b?.score ?? '–'}</span></button>`; }).join('')}</div>
    <div class="dur"><span>${S.days > 1 ? `${fmt(sel[0], { weekday: 'short', day: 'numeric', month: 'numeric' })} bis ${fmt(sel.at(-1), { weekday: 'short', day: 'numeric', month: 'numeric' })}` : fmt(S.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      <div><button data-act="less" aria-label="Ein Tag weniger" ${S.days < 2 ? 'disabled' : ''}>−</button><b>${S.days} ${S.days > 1 ? 'Tage' : 'Tag'}</b><button data-act="plus" aria-label="Ein Tag mehr" ${S.days >= maxDays ? 'disabled' : ''}>+</button></div></div>
    ${driveErr ? '<p class="hint"><b>Fahrzeiten gerade nicht verfügbar.</b> Die Entfernung zählt deshalb im Moment nicht mit.</p>' : ''}
    ${W.stale ? '<p class="hint"><b>Keine Verbindung.</b> Du siehst die zuletzt geladenen Wetterdaten.</p>' : ''}${body}${foot()}`;
  if (scroll != null) $('.days').scrollLeft = scroll;
}
const hi = t => esc(t).replace(/(\d+(?:,\d)? (?:Std\. Sonne|cm Neuschnee))/g, '<b class="hi">$1</b>');
const mapUrl = a => `https://maps.apple.com/?daddr=${a.lat},${a.lon}&dirflg=d`;
// Plan für den Tag: wohin genau, wann los, was anziehen
// Snowpark-Ansicht: der Park ist die Hauptsache, das Skigebiet steht klein dabei
function loadParks() {
  if (!parkLoading) parkLoading = Promise.all([
    loadParkWeather().then(x => { PW = x; }).catch(() => { parkErr = true; }),
    loadParkDrive(S.start).then(x => { PD = x; }).catch(() => { PD = null; }),
  ]).then(() => { if (S.pref === 'park' && !location.hash.slice(1)) home(); });
  return parkLoading;
}
const parkMeta = x => [x.p.resort, x.min != null ? hm(x.min) + ' Fahrt' : null].filter(Boolean).join(' · ');
const parkWx = x => !x.d ? 'Wetter für diesen Tag noch nicht da' : `${h(x.d.sun)} Std. Sonne, Böen ${x.d.gust} km/h, ${Math.round(x.d.temp)} Grad`;
function parkMore(x) {
  const p = x.p, ext = [p.lift && 'eigener Parklift', p.shape && 'täglich geshapt', p.night && 'Nightpark'].filter(Boolean);
  const map = p.rid ? RESORTS.find(r => r.id === p.rid)?.access[0] : null, lv = p.lv && !p.rough ? ['Einsteiger', 'Mittel', 'Fortgeschritten', 'Pro'].map((t, i) => `${t} ${stars(p.lv[i])}`).join('<br>') : '';
  return `<div class="pmore">
    ${x.c ? `<p><b>Schnee:</b> ${esc(x.c.snow.t)}. ${esc(x.c.snow.x || '')}</p>` : ''}
    <p><b>Wetter am Park${p.z ? ` (${p.z} m)` : ''}:</b> ${esc(parkWx(x))}</p>
    ${lv ? `<p><b>Lines laut Verband:</b><br>${lv}</p>` : ''}
    ${ext.length ? `<p>${cap(ext.join(', '))}.</p>` : ''}${p.season ? `<p>Saison: ${esc(p.season)}</p>` : ''}
    <p class="sub" style="font-size:13px">Punkte: Ausstattung ${x.q}${x.cond != null ? `, Bedingungen ${x.cond}` : ''}, dazu Abzug für lange Fahrt.${p.rough ? ' Ausstattung grob geschätzt.' : ''}</p>
    <div class="btns">${p.rid ? `<button class="btn" data-open="${p.rid}">Skigebiet in Better Ski ansehen</button>` : ''}
    <a class="btn" href="${mapUrl(map || p)}">Route${map ? ' zur Talstation' : ''}</a>
    ${p.web ? `<a class="btn" href="${esc(p.web)}" target="_blank" rel="noopener">Website: Ist der Park offen?</a>` : ''}</div></div>`;
}
const parkTop = (d, max) => { const x = rankParks(PW, PD, [d], S.mix).find(x => x.min == null || x.min <= max); return x?.d ? x : null; };
function parkBody(sel, max) {
  loadParks();
  if (!PW && !parkErr) return '<p class="load">Wetter für die Snowparks wird geladen …</p>';
  const all = rankParks(PW, PD, sel, S.mix), L = all.filter(x => S.pall || x.min == null || x.min <= max), top = L[0];
  const seg = `<div class="seg" role="group" aria-label="Was dir wichtiger ist">${Object.entries(MIX).map(([k, t]) => `<button data-mix="${k}" aria-pressed="${k === S.mix}">${t}</button>`).join('')}</div>`;
  if (!top) return seg + `<p class="hint">Kein Park liegt innerhalb von ${hm(max)}. <button class="more" data-act="pall">Alle Parks im Alpenraum zeigen</button></p>`;
  const row = (x, i) => `<details class="prow"><summary><span class="r num">${i}</span><span><b>${esc(x.p.name)}</b><small>${esc(parkMeta(x))}</small><small class="hi">${esc(featText(x.p))}</small></span><span class="s num ${cls(x.score)}">${x.score}</span></summary>${parkMore(x)}</details>`;
  return `${parkErr ? '<p class="hint"><b>Wetter für die Parks nicht erreichbar.</b> Die Rangliste zählt gerade nur die Ausstattung.</p>' : ''}${seg}
    <div class="hero">
      <div class="top"><div><small>Bester Snowpark für dich</small><h2>${esc(top.p.name)}</h2><small>${esc(parkMeta(top))}</small></div>
      <div class="score num">${top.score}<small>von 100</small></div></div>
      <p class="why"><b class="hi">${esc(featText(top.p))}</b></p>
      ${parkMore(top)}
    </div>
    ${shareBtn(`${fmt(S.date, { weekday: 'long', day: 'numeric', month: 'numeric' })}: bester Snowpark ist ${top.p.name} in ${top.p.resort} (${top.score} von 100 Punkten). ${featText(top.p)}.`, '')}
    <h3>Weitere Parks</h3><div class="list">${L.slice(1, S.all ? 99 : 10).map((x, i) => row(x, i + 2)).join('')}</div>
    ${L.length > 10 ? `<button class="more" data-act="all">${S.all ? 'Weniger zeigen' : `Alle ${L.length} Parks zeigen`}</button>` : ''}
    <button class="more" data-act="pall">${S.pall ? `Nur Parks bis ${hm(max)} Fahrt` : `Auch weiter weg suchen (alle ${all.length} Parks)`}</button>
    <p class="sub" style="font-size:12.5px;margin-top:14px">${SOURCE}</p>`;
}
// Empfehlung an Freunde schicken (Teilen-Menü des iPhones, sonst kopieren)
let SHARE = null;
const shareBtn = (text, id) => { SHARE = { text, id }; return '<button class="more" data-act="share">Empfehlung mit Freunden teilen</button>'; };
async function share(b) {
  const url = location.origin + location.pathname + (SHARE.id ? '#' + SHARE.id : ''), text = SHARE.text + ' Gefunden mit Better Ski.';
  try { if (navigator.share) await navigator.share({ title: 'Better Ski', text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); b.textContent = 'Text kopiert'; } }
  catch (x) { if (x.name !== 'AbortError') b.textContent = 'Teilen hat nicht geklappt'; }
}
function planCard(top) {
  const a = top.drive?.at || top.r.access[0], dp = top.drive && departure(top.drive.min, S.date, liftStart(top.r.id, a.n).min), x = top.days[0];
  const o = outfit(x.d, x.s, S.pref, latestDanger(AV, top.r.id)?.max), tk = ticketShort(top.r.id, S.own);
  return `<div class="plan"><div class="pl"><small>Ziel${station(a).place ? ': ' + esc(station(a).place) : ''}</small><b>Talstation ${esc(station(a).lift)}</b><a class="btn p sm" href="${mapUrl(a)}">Route</a></div>
    ${dp ? `<div class="pl"><small>Losfahren</small><b><span class="hi">${dp.busy ? dp.high : dp.low} Uhr</span></b><span class="sub">${dp.busy ? `viel Verkehr${dp.why ? ' (' + dp.why + ')' : ''}, sonst ${dp.low}` : `wenig Verkehr, bei Stau ${dp.high}`}</span></div>` : ''}
    <button class="pl" data-open="${top.r.id}" data-to="outfit"><small>Outfit</small><b>${esc(o.short)}</b><span class="sub">${esc(o.lens.split(' (')[0])} · ${esc(o.ski.split(',')[0])}</span></button>${tk ? `<button class="pl${dp ? ' wide' : ''}" data-open="${top.r.id}" data-to="tickets"><small>Ticket</small><b>${tk.main}</b><span class="sub">${esc(tk.sub)}</span></button>` : ''}</div>`;
}
function outfitCard(r, d, s, dr) {
  const o = outfit(d, s, S.pref, latestDanger(AV, r.id)?.max), a = dr?.at || r.access[0], ls = liftStart(r.id, a.n), dp = dr && departure(dr.min, S.date, ls.min);
  const li = (k, v) => `<li><span>${k}</span><b>${esc(v)}</b></li>`;
  return `<h3 id="outfit">Dein Plan</h3><div class="card"><ul class="kit">${li('Ziel', station(a).text)}${dp ? li('Ankommen', dp.arrive + ' Uhr') + li('Losfahren', `${dp.low} Uhr, bei viel Verkehr ${dp.high} Uhr`) : ''}</ul>
    <p class="sub" style="font-size:13.5px">Gerechnet mit Liftstart um ${ls.text} Uhr ${ls.sure ? 'laut Skigebiet' : '(übliche Zeit, nicht bestätigt)'}, Skibetrieb bis ${ls.to} Uhr, und ${SETUP} Minuten für Parken, Umziehen und Ticket. Den echten Stau zeigt dir die Route in Karten.${dp?.busy ? ` An diesem Tag ist eher viel los${dp.why ? ': ' + dp.why : ''}.` : ''}</p>
    <div class="btns"><a class="btn p" href="${mapUrl(a)}">Route zur Talstation</a></div></div>
    <h3>Was du anziehst</h3><div class="card"><p><b class="hi">${esc(o.warmth)}</b></p><ul class="kit">${li('Oben, von innen', o.top.join(' → '))}${li('Unten', o.legs.join(', '))}${li('Dazu', o.extra.join(', '))}${li('Brille', o.lens)}${li('Ski', o.ski)}${li('Rucksack', o.pack)}</ul>
    <p class="sub" style="font-size:13.5px">Grundlage: gefühlt ${Math.round(s.feels)} °C am Berg, Böen bis ${d.gust} km/h, ${String(d.sun).replace('.', ',')} Std. Sonne.${o.off ? ' Ob du abseits fahren kannst, entscheidet der Lagebericht, nicht die App.' : ''}</p></div>`;
}
// Nachtskifahren: Hinweis auf der Startseite und Karte beim Gebiet
const clock = m => `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;
// Abfahrt zum Flutlicht: Feierabendverkehr eingerechnet, 25 Minuten fürs Umziehen
const nightLeave = (n, dr) => { if (!dr) return null; const [hh, mm] = (n.aim || n.from).split(':').map(Number); return clock(hh * 60 + mm - dr.min * 1.3 - 10 - 25); };
const nightPrice = n => n.price ? (n.pass ? `${euro(n.price[0])}, mit Tagesskipass frei` : euro(n.price[0])) : 'Preis beim Skigebiet';
function nightHint() {
  // Nur Gebiete in deiner Fahrzeit (bei unbekannter Fahrzeit alle), nächstes zuerst, höchstens zwei
  return Object.keys(NIGHT).map(id => ({ id, n: nightOn(id, S.date), r: RESORTS.find(x => x.id === id), d: W.by[id]?.[S.date], dr: DR?.[id] }))
    .filter(x => x.n && x.r && x.d && (!x.dr || x.dr.min <= S.max1)).sort((a, b) => (a.dr?.min ?? 999) - (b.dr?.min ?? 999)).slice(0, 2).map(({ id, n, r, d, dr }) => {
    const e = nightRate(d.eve), go = nightLeave(n, dr);
    return `<button class="night" data-open="${id}" data-to="night"><small>Am Abend: Nachtskifahren</small><b>${esc(r.name)}${n.where ? ` (${esc(n.where)})` : ''}, ${n.from} bis ${n.to} Uhr</b>
      <span>${e ? `<b class="hi">${e.t}</b>${e.minus.length ? ` (${esc(e.minus.join(', '))})` : ''} · ` : ''}${Math.round(d.eve.temp)} °C${e?.minus.some(x => x.startsWith('Böen')) ? '' : `, Böen ${d.eve.gust} km/h`}${dr ? ` · ${hm(dr.min)} Fahrt` : ''}${go ? `, los um ${go} Uhr` : ''} · ${nightPrice(n)}${unsure(n, S.date) ? ' · <b class="hi">Start noch nicht bestätigt</b>, vorher nachsehen' : ''}</span></button>`;
  }).join('');
}
function nightCard(id, d, dr) {
  const all = NIGHT[id]; if (!all) return '';
  // Heute gültige Zeit, sonst die der Saisonphase, sonst alle Orte (z. B. Fiss und Serfaus)
  const on = nightOn(id, S.date), md = S.date.slice(5), phase = all.filter(x => x.start <= x.end ? md >= x.start && md <= x.end : md >= x.start || md <= x.end);
  const show = on ? [on] : phase.length ? phase : all.filter((x, i) => all.findIndex(y => y.where === x.where) === i), n = show[0];
  const e = nightRate(d.eve), go = on && nightLeave(on, dr);
  return `<h3 id="night">Nachtskifahren</h3><div class="card">${show.map(x => `<p><b>${nightDays(x.days)}, ${x.from} bis ${x.to} Uhr</b> auf der ${esc(x.run)}</p>`).join('')}
    ${!phase.length ? `<p class="sub" style="font-size:14px">Flutlicht-Saison: ${all.map(x => `${x.maybe ? 'voraussichtlich ab Anfang Januar' : `${+x.start.slice(3)}.${+x.start.slice(0, 2)}.`} bis ${+x.end.slice(3)}.${+x.end.slice(0, 2)}.`).filter((x, i, a) => a.indexOf(x) === i).join(', ')}</p>` : ''}
    ${on && unsure(on, S.date) ? '<p class="hi">Der Start ist noch nicht bestätigt. Schau vor der Fahrt beim Skigebiet nach.</p>' : ''}${on && e ? `<p style="margin-top:8px">An diesem Abend: <b class="hi">${e.t}</b>. ${esc(cap([...e.minus, ...e.plus].join(', ') || 'ruhiges Wetter'))}, ${Math.round(d.eve.temp)} °C${[...e.minus, ...e.plus].some(x => x.startsWith('Böen')) ? '' : `, Böen bis ${d.eve.gust} km/h`}.${go ? ` Losfahren um ${go} Uhr, mit Feierabendverkehr gerechnet.` : ''}</p>` : `<p class="sub" style="font-size:14px">An diesem Tag gibt es kein Flutlicht.</p>`}
    ${n.price ? `<p class="sub" style="margin:8px 0 0">Abendkarte</p><ul class="kit"><li><span>Erwachsene</span><b>${euro(n.price[0])}</b></li><li><span>Jugend</span><b>${euro(n.price[1])}</b></li><li><span>Kind</span><b>${euro(n.price[2])}</b></li></ul>` : ''}
    <p class="sub" style="font-size:13.5px">${esc(n.note)} Ob das Flutlicht wirklich läuft, steht beim <a href="${esc(n.url)}" target="_blank" rel="noopener">Skigebiet</a>.</p></div>`;
}
// Preise der Tageskarte und welche Saisonkarten gelten
function ticketCard(id) {
  const t = TICKETS[id]; if (!t) return '';
  const own = S.own && t.pass.includes(S.own), ab = t.ab ? 'ab ' : '';
  const li = (k, v) => `<li><span>${k}</span><b>${ab}${euro(v)}</b></li>`;
  return `<h3 id="tickets">Tickets</h3><div class="card">${own ? `<p><b class="hi">Mit deiner ${esc(PASSES[S.own].name)} inklusive</b>${S.own === 'frei' && id === '0eb3f50550' ? ' (3 Tage pro Winter)' : ''}</p>` : ''}
    <p class="sub" style="margin:0">Tageskarte an der Kasse, Hauptsaison</p><ul class="kit">${li('Erwachsene', t.p[0])}${li('Jugend', t.p[1])}${li('Kind', t.p[2])}</ul>
    ${t.note ? `<p class="sub" style="font-size:13.5px">${esc(t.note)}.</p>` : ''}
    <p class="sub" style="font-size:13.5px">${t.pass.length ? 'Gilt auch mit: ' + t.pass.map(k => esc(PASSES[k].name)).join(', ') + '.' : 'Keine der Tiroler Saisonkarten gilt hier.'} Wer als Jugend oder Kind zählt, legt jedes Gebiet nach Jahrgang fest.</p>
    <p class="sub" style="font-size:13px">Stand ${fmt(CHECKED, { day: 'numeric', month: 'numeric', year: 'numeric' })}, Winter ${SEASON}. <a href="${esc(t.url)}" target="_blank" rel="noopener">Alle Preise beim Skigebiet</a></p></div>`;
}
const frac = v => v[1] ? `${v[0].toLocaleString('de-DE')} von ${v[1].toLocaleString('de-DE')}` : v[0].toLocaleString('de-DE');
const liftText = l => !l ? '' : l.lifts ? `${frac(l.lifts)} ${l.note?.includes('zusammen') ? 'Anlagen' : l.lifts[1] ? 'Liften' : 'Lifte'} offen${l.note?.includes('ganze') ? ' (ganze Region)' : ''}` : `${frac(l.slopes)} Pisten offen`;
// Skitag merken: alles bleibt auf dem Gerät, siehe sw.js
let WATCH = null, SUB = null;
const isWatched = () => WATCH && WATCH.date === S.date && WATCH.days === S.days && WATCH.pref === S.pref;
const dayText = w => fmt(w.date, { weekday: 'short', day: 'numeric', month: 'numeric' }) + (w.days > 1 ? ` (${w.days} Tage)` : '') + `, ${PREFS[w.pref].label}`;
function watchBar() {
  if (isWatched()) return `<button class="btn watch" data-act="watch">✓ Skitag gemerkt${SUB ? '' : ', Mitteilungen einrichten'}</button>`;
  return `<button class="btn watch" data-act="watch">${WATCH ? 'Diesen Skitag statt ' + fmt(WATCH.date, { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' merken' : 'Skitag merken und benachrichtigen'}</button>`;
}
async function saveWatch() {
  const top = rank(S.date, S.days)[0], n = S.days > 1;
  WATCH = { date: S.date, days: S.days, pref: S.pref, max: n ? S.maxN : S.max1, max1: S.max1, drive: DR, auto: WATCH?.auto || false, last: top && { id: top.r.id, name: top.r.name, score: top.score } };
  await push.setWatch(WATCH);
}
function watchDialog(msg = '') {
  const el = $('#settings'), w = WATCH; let b;
  if (!push.supported() || !push.standalone()) b = `<p class="sub">Dein Skitag ist gemerkt. Mitteilungen gehen auf dem iPhone nur, wenn du die App über das Symbol auf dem <b>Home-Bildschirm</b> öffnest (ab iOS 18.4).</p>`;
  else if (!SUB) b = `<p class="sub">Jeden Morgen gegen 7 Uhr sagt dir dein iPhone, ob die Empfehlung noch gilt. Dein Skitag und dein Startort bleiben auf dem Gerät.</p><div class="btns"><button class="btn p" data-act="subscribe">Mitteilungen erlauben</button></div>`;
  else b = `<p class="sub">Mitteilungen sind auf diesem Gerät erlaubt. Damit morgens die Mitteilung kommt, schick diesen Code einmal an die Person, von der du den Link hast. Danach nicht mehr:</p><textarea id="code" readonly rows="4">${esc(push.code(SUB))}</textarea><div class="btns"><button class="btn p" data-act="copy">Code kopieren</button></div>`;
  el.innerHTML = `<h2>${w ? esc(dayText(w)) : 'Kein Skitag gemerkt'}</h2>${msg ? `<p class="hint">${msg}</p>` : ''}${w ? `${b}
    <label class="check"><input type="checkbox" id="auto" ${w.auto ? 'checked' : ''}> Danach automatisch den nächsten Samstag beobachten</label>
    <p class="sub" style="font-size:13.5px">Ohne Haken schalten sich die Mitteilungen am Morgen nach dem Skitag ab. Für den nächsten brauchst du dann einen neuen Code.</p>
    <div class="btns"><button class="btn" data-act="unwatch">Skitag nicht mehr beobachten</button>` : '<div class="btns">'}<button class="btn" data-act="close">Fertig</button></div>`;
  if (w) $('#auto').onchange = async e => { WATCH.auto = e.target.checked; await push.setWatch(WATCH); };
  el.onclose = route; if (!el.open) el.showModal();
}
function row(x, i) {
  const a = f => x.days.reduce((q, y) => q + f(y), 0) / x.days.length, fresh = Math.max(...x.days.map(y => y.d.fresh));
  return `<button class="row" data-open="${x.r.id}"><span class="r num">${i}</span><span><b>${esc(x.r.name)}</b><small><span class="hi">${esc(snowCast(x.days[0].d, S.pref).main.t)}</span> · ${h(a(y => y.d.sun))} h Sonne · ${Math.round(fresh)} cm neu · ${x.drive ? hm(x.drive.min).replace('Std.', 'h') + ' Fahrt' : esc(x.r.region)}${LI[x.r.id] ? `<br>${cap(liftText(LI[x.r.id]))}` : ''}</small></span><span class="s num ${cls(x.score)}">${x.score}</span></button>`;
}
const foot = () => `<div class="foot"><p>Stand Wetter: ${new Date(W.at).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} Uhr. <button data-act="reload" style="text-decoration:underline;min-height:32px">Neu laden</button></p>
<p>Offene Lifte zählen für die nächsten 3 Tage mit, soweit bekannt. Auslastung ist geschätzt, Fahrzeiten gelten ohne Stau.</p>
<p>Wetter: <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0). Pisten und Route: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://openskimap.org">OpenSkiMap</a>, OSRM. Lawinen: <a href="https://avalanche.report">avalanche.report</a>, EAWS. Ticketpreise: Seiten der Skigebiete, Stand ${fmt(CHECKED, { day: 'numeric', month: 'numeric', year: 'numeric' })}.</p></div>`;

function detail(id) {
  const r = RESORTS.find(x => x.id === id), d = W.by[id]?.[S.date]; if (!r || !d) { location.hash = ''; return; }
  const dr = DR?.[id], a = dangerFor(AV, id, S.date), l = a || latestDanger(AV, id), s = sc(r, d, S.date, S.pref), li = LI[id], at = dr?.at || r.access[0];
  const km = r.km.blau + r.km.rot + r.km.schwarz, N = { sun: 'Sonne', sight: 'Sicht', wind: 'Wind', temp: 'Temperatur', cold: 'Schnee bleibt kalt', snow: 'Neuschnee', crowd: 'Wenig los', terrain: 'Pisten', park: 'Park', snowq: 'Pistenschnee' };
  const fact = (k, v, x = '') => `<div><small>${k}</small><b class="num">${v}</b><small>${x}</small></div>`;
  const D = dates(), el = $('#detail');
  el.innerHTML = `<button class="back" data-act="back">‹ Zurück</button><h1>${esc(r.name)}</h1>
  <p class="sub">${fmt(S.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${PREFS[S.pref].label} · ${trust(S.date)}</p>
  <h3>Am Berg auf ${r.mt.z.toLocaleString('de-DE')} m</h3>
  <div class="facts">${fact('Sonne', h(d.sun) + ' Std.', 'zwischen 9 und 16 Uhr')}${fact('Neuschnee', Math.round(d.fresh) + ' cm', 'in 72 Std. bis 9 Uhr')}${fact('Temperatur', Math.round(d.temp) + ' °C', `gefühlt ${Math.round(s.feels)} °C, Tal ${Math.round(d.vTemp)} °C`)}${fact('Wind', d.gust + ' km/h', 'stärkste Böe')}${fact('Sicht', s.parts.sight >= 70 ? 'Gut' : s.parts.sight >= 45 ? 'Mittel' : 'Schlecht', 'aus Wolken und Schneefall')}${fact('Auslastung', s.crowd >= 75 ? 'Hoch' : s.crowd >= 45 ? 'Mittel' : 'Niedrig', 'Schätzung')}</div>
  ${explore.lookCard(id)}
  ${(() => { const c = snowCast(d, S.pref); return `<h3>So wird der Schnee</h3><div class="card"><p class="cast"><b class="hi">${esc(c.main.t)}</b></p><p>${esc(c.main.x)}</p><p class="sub" style="font-size:14px;margin-top:8px">${S.pref === 'powder' ? 'Auf der Piste' : 'Abseits'}: ${esc(c.side.t)}.</p><p class="sub" style="font-size:13px;margin-top:6px">Geschätzt aus Neuschnee (${Math.round(d.fresh)} cm in 72 Std.)${d.snowT != null && d.fresh >= 1 ? `, ${String(d.snowT).replace('.', ',')} °C beim Schneefall` : ''}, Wärme der letzten Tage und Sonne. Pistenpflege und Hangrichtung kennt die App nicht.</p></div>`; })()}
  ${outfitCard(r, d, s, dr)}${tipsCard(r, d, s)}${wayCard(r, dr)}
  <h3>Lifte und Schnee, aktueller Stand</h3>${snowFacts(r, li)}${li ? `<div class="facts">${li.lifts ? fact(li.note?.includes('zusammen') ? 'Lifte und Pisten' : 'Lifte offen', frac(li.lifts)) : ''}${li.km ? fact('Pisten offen', frac(li.km) + ' km') : li.slopes ? fact('Pisten offen', frac(li.slopes)) : ''}</div><p class="sub" style="font-size:13.5px">Laut <a href="${esc(li.url)}" target="_blank" rel="noopener">Skigebiet</a>, abgerufen ${new Date(li.at).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} Uhr${li.note ? '. Gezählt: ' + esc(li.note) : ''}.</p>` : '<div class="card">Offene Lifte gibt es hier noch nicht automatisch. Bitte unten beim Skigebiet nachsehen.</div>'}
  <div class="btns" style="margin-top:10px">${explore.camLink(id)}</div>
  <h3>Tagesverlauf</h3><div class="card scroll"><table><tr><th>Uhr</th><th>Grad</th><th>Sonne</th><th>Wolken</th><th>Schnee</th><th>Böen</th></tr>${d.hours.map(x => `<tr><td>${x[0]}</td><td>${x[1]}°</td><td>${x[3]} Min.</td><td>${x[5]} %</td><td>${x[4] ? x[4].toLocaleString('de-DE') + ' cm' : '–'}</td><td>${x[2]}</td></tr>`).join('')}</table></div>
  <h3>Lawinenlage</h3><div class="card">${l ? `<b>Stufe ${l.max} von 5</b> ${['', 'gering', 'mäßig', 'erheblich', 'groß', 'sehr groß'][l.max]}${l.high && l.low && l.high !== l.low ? `, oben ${l.high}, unten ${l.low}` : ''}<p class="sub">${a ? 'Bericht für diesen Tag.' : `Letzter Bericht vom ${fmt(l.date, { day: 'numeric', month: 'long' })}. Für deinen Tag gibt es noch keinen.`}${l.max >= 3 ? ' <span class="warn">Abseits der Pisten kritisch.</span>' : ''}</p>` : 'Gerade kein Bericht verfügbar.'}<p class="sub">Abseits der Piste entscheidet immer der volle Lagebericht: <a href="https://avalanche.report/">avalanche.report</a> oder <a href="https://lawinen.report/">lawinen.report</a>.</p></div>
  <h3>So kommen die ${s.score} Punkte zustande</h3><div class="card bars">${Object.keys(PREFS[S.pref].w).map(k => `<div class="bar"><span>${N[k]}</span><i style="--p:${Math.round(s.parts[k])}%"></i><span class="num">${Math.round(s.parts[k])}</span></div>`).join('')}${s.f < .995 ? `<p class="sub" style="font-size:14px">Weil nicht alles offen ist: ${s.base} auf ${s.score} Punkte.</p>` : ''}${dr ? `<p class="sub" style="font-size:14px">In der Rangliste kommen für die Anfahrt bis zu 10 Punkte Abzug dazu.</p>` : ''}</div>
  <h3>Pisten</h3><div class="card"><b>Rund ${km} km</b>, ${r.bottom.toLocaleString('de-DE')} bis ${r.top.toLocaleString('de-DE')} m<div class="km"><i class="d-easy" style="--f:${r.km.blau}"></i><i class="d-intermediate" style="--f:${r.km.rot}"></i><i class="d-advanced" style="--f:${r.km.schwarz}"></i></div><p class="sub">${r.km.blau} km blau, ${r.km.rot} km rot, ${r.km.schwarz} km schwarz</p>
  <ul class="runs">${r.runs.map(x => `<li><span><i class="dot d-${x.d}"></i>${esc(x.n)}</span><span>${x.km.toLocaleString('de-DE')} km, ${x.hm} Hm</span></li>`).join('')}</ul></div>
  <h3>Snowpark</h3><div class="card">${r.park ? `${r.parks.map(esc).join(', ') || 'Vorhanden'}<p class="sub">Ob der Park gerade offen ist, steht beim Skigebiet.</p>` : r.parks.length ? `Kein großer Snowpark, aber: ${r.parks.map(esc).join(', ')}<p class="sub">Ob gerade offen ist, steht beim Skigebiet.</p>` : 'Das Skigebiet nennt keinen Snowpark.'}</div>
  <h3>Nächste 7 Tage am Berg</h3><div class="card scroll"><table><tr><th>Tag</th><th>Grad</th><th>Sonne</th><th>Schnee</th><th>Böen</th><th>Punkte</th></tr>${D.slice(Math.max(0, Math.min(D.indexOf(S.date) - 1, D.length - 7))).slice(0, 7).map(x => { const y = W.by[id][x]; return `<tr class="${x === S.date ? 'on' : ''}"><td>${fmt(x, { weekday: 'short', day: 'numeric' })}</td><td>${Math.round(y.temp)}°</td><td>${h(y.sun)} h</td><td>${Math.round(y.snowDay)} cm</td><td>${y.gust}</td><td>${sc(r, y, x, S.pref).score}</td></tr>`; }).join('')}</table></div>
  ${nightCard(r.id, d, dr)}${ticketCard(r.id)}
  <h3>Anfahrt</h3><div class="card">${dr ? `<b>${hm(dr.min)}</b> ab ${esc(S.start.name)}, ohne Stau` : 'Fahrzeit gerade nicht verfügbar'}<p class="sub">Schnellste Talstation: ${esc(station(at).text)}, ${at.z.toLocaleString('de-DE')} m</p></div>
  <div class="btns"><a class="btn p" href="${mapUrl(at)}">Route in Karten öffnen</a>${explore.camLink(id)}<a class="btn" href="${esc(r.web)}" target="_blank" rel="noopener">Lifte, Tickets, Pistenplan beim Skigebiet</a></div>${foot()}`;
}
// Schneehöhe: vom Skigebiet, sonst grob aus dem Wettermodell. Dazu Neuschnee aus der Prognose.
function snowFacts(r, li) {
  const t = iso(new Date()), n = W.by[r.id][t], f = (k, v, x) => `<div><small>${k}</small><b class="num">${v}</b><small>${x}</small></div>`, s = li?.snow;
  if (s?.berg == null) setTimeout(() => modelDepth(r).then(v => { const b = $('#mdepth'); if (b && v != null) { b.querySelector('b').textContent = `ca. ${v} cm`; } }).catch(() => { const b = $('#mdepth b'); if (b) b.textContent = 'unbekannt'; }));
  return `<div class="facts" style="margin-bottom:10px">${s?.berg != null ? f('Schneehöhe Berg', s.berg + ' cm', 'laut Skigebiet') : `<div id="mdepth"><small>Schneehöhe Berg</small><b class="num">…</b><small>grob, aus dem Wettermodell</small></div>`}${s?.tal != null ? f('Schneehöhe Tal', s.tal + ' cm', 'laut Skigebiet') : ''}${n ? f('Neuschnee heute', Math.round(n.snowDay) + ' cm', 'laut Prognose am Berg') + f('Letzte 3 Tage', Math.round(n.fresh) + ' cm', 'Neuschnee bis heute früh') : ''}</div>`;
}
// Empfohlene Runden für heute: Lift plus Pisten, passend zu Wetter, Sonne und Vorliebe
const statusOf = (N, li) => li && Date.now() - li.at < 36 * 3600e3 ? closedFeatures(N, li) : { closed: new Set(), known: new Set() };
function tipsCard(r, d, s) {
  setTimeout(async () => {
    const box = $('#tipbox'); if (!box) return; let N;
    try { N = await loadNet(r.id); } catch { box.innerHTML = '<p class="sub" style="font-size:14px">Pistenplan gerade nicht erreichbar.</p>'; return; }
    if ($('#tipbox') !== box) return;
    const st = statusOf(N, LI[r.id]), R = recommend(N, d, s.parts.sight, S.pref, st);
    if (!R) { box.innerHTML = '<p class="sub" style="font-size:14px">Für dieses Gebiet reichen die Kartendaten nicht für Empfehlungen.</p>'; return; }
    const PK = parkTips(N, s.parts.sight, st), inNavi = new Set(allPlaces(N).filter(x => x.park).map(x => x.pv)), parkHtml = PK.length ? `<p style="margin:${S.pref === 'park' ? '0' : '14px'} 0 4px"><b>Snowparks und Funslopes</b></p><ul class="parks">${PK.slice(0, S.pref === 'park' ? 6 : 3).map(p => `<li>${inNavi.has(p.v) ? `<button class="pnav" data-park="${esc(p.name)}" data-pv="${p.v}">Hinfahren</button>` : ''}<b>${esc(p.name)}</b>${/park|slope/i.test(p.name) ? '' : ` <i class="tag">${p.kind === 'park' ? 'Snowpark' : 'Funslope'}</i>`}<br><span class="sub">${p.z.toLocaleString('de-DE')} m${p.lifts.length ? ` · ${p.closed ? 'Lift heute zu: ' : 'mit '}${esc(p.lifts.slice(0, 2).join(' oder '))}` : ''}</span></li>`).join('')}</ul>${S.pref === 'park' && s.parts.sight < 45 ? '<p class="sub" style="font-size:13.5px">Bei schlechter Sicht stehen tiefe Parks vorn: Kicker brauchen Kontrast.</p>' : ''}` : (S.pref === 'park' ? '<p class="sub" style="font-size:14px">In den Kartendaten ist für dieses Gebiet kein Snowpark eingezeichnet.</p>' : '');
    const label = (p, i) => p.half === 'am' ? 'Vormittags' : p.half === 'pm' ? 'Nachmittags' : i ? 'Auch gut' : 'Am besten heute';
    const icon = { blau: 'blau', rot: 'rot', schwarz: 'schwarz', route: 'Skiroute' };
    box.innerHTML = `${S.pref === 'park' ? parkHtml : ''}${R.fog ? '<p class="sub" style="font-size:14px;margin-bottom:6px">Heute ist die Sicht schlecht, deshalb stehen tiefe Runden vorn.</p>' : ''}
      <ol class="way tips">${R.list.map((p, i) => `<li><span class="ic">${i + 1}</span><button class="tipb" data-tip="${i}"><small class="when">${label(p, i)}</small><b>${esc(p.c.name)}</b>${p.c.diffs.map(x => ` <i class="tag t-${x}">${icon[x]}</i>`).join('')}
        <br><span class="sub" style="font-size:14px">${p.c.bot.toLocaleString('de-DE')} bis ${p.c.top.toLocaleString('de-DE')} m${p.c.names.length ? ' · ' + esc(p.c.names.slice(0, 3).join(', ')) : ''}</span>
        ${p.why.length ? `<br><span style="font-size:14px">${esc(cap(p.why.slice(0, 3).join(', ')))}.</span>` : ''}<br><small>Eine Runde dauert etwa ${p.c.lap} Minuten</small><span class="tipgo">Abfahrten auf der Karte ansehen ›</span></button></li>`).join('')}</ol>
      <p class="sub" style="font-size:13.5px">Eine Runde heißt: mit dem Lift hoch und auf einer der Pisten wieder zur Talstation des Lifts. ${R.any ? 'Was laut Skigebiet heute zu ist, ist rausgenommen.' : 'Ob alles offen ist, weiß die App für dieses Gebiet nicht.'} Hangrichtung, Höhe und Parks stammen aus OpenStreetMap.</p>${S.pref !== 'park' ? parkHtml : ''}`;
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tip) rounds.open(N, R.list[+b.dataset.tip], { rid: r.id, esc, shut: st.closed, go: c => navTo(x => x.kind === 'Talstationen' && (x.targets[0] === N.f[c.li][4][0] || x.name === `${c.name}, Talstation`)) }); else if (b.dataset.pv) navTo(x => x.park && x.pv === +b.dataset.pv && x.park === b.dataset.park); };
  });
  return `<h3 id="tips">Empfohlene Runden</h3><div class="card" id="tipbox"><p class="sub" style="font-size:14px">Pistenplan wird geladen …</p></div>`;
}
// Zurück zum Auto: schnellster Weg über Pisten und Lifte zur Talstation
function wayCard(r, dr) {
  setTimeout(() => wayInit(r, dr));
  return `<h3 id="way">Navi im Skigebiet</h3><div class="card" id="waybox"><p class="sub" style="font-size:14px">Pistenplan wird geladen …</p></div>`;
}
const optGroups = (L, sel) => [...new Set(L.map(p => p.kind))].map(k => `<optgroup label="${k}">${L.map((p, i) => p.kind === k ? `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(p.name)}</option>` : '').join('')}</optgroup>`).join('');
async function wayInit(r, dr) {
  const box = $('#waybox'); if (!box) return;
  let N; try { N = await loadNet(r.id); } catch { box.innerHTML = '<p class="sub" style="font-size:14px">Für dieses Gebiet gibt es noch keinen Pistenplan. Prüf deine Verbindung.</p>'; return; }
  if ($('#waybox') !== box) return;
  // Ziele: zuerst das Auto (jede Talstation mit Parkplatz), dann alle Orte; Starts: alle Orte
  const want = (dr?.at || r.access[0]).n, A = allPlaces(N);
  const D = [...carNodes(N).map(c => ({ name: `Zum Auto: Talstation ${c.name}`, targets: [c.v], kind: 'Zurück zum Auto', car: c.name })), ...A];
  box.innerHTML = `<p class="sub" style="font-size:14px">Zu Hütten, Pisten, Stationen${N.pk?.length ? ' und Snowparks' : ''}: Die App sucht den schnellsten Weg über Pisten und Lifte.</p>
    <div class="btns"><button class="btn p" data-act="gps">📍 Ich bin hier</button></div>
    <label for="wayFrom">Oder ich bin bei</label><select id="wayFrom"><option value="">Hütte, Station, Piste oder Park wählen</option>${optGroups(A)}</select>
    <label for="wayTo">Ich will zu</label><select id="wayTo">${optGroups(D, Math.max(0, D.findIndex(d => d.car === want)))}</select>
    <div id="wayOut"></div>`;
  box.N = N; box.rid = r.id; box.A = A; box.D = D;
  $('#wayFrom').onchange = e => { if (e.target.value !== '') wayShow(A[+e.target.value].v); };
  $('#wayTo').onchange = () => box.from != null && wayShow(box.from, box.note);
}
// Ziel im Navi vorwählen und hinspringen
function navTo(test) {
  const box = $('#waybox'), i = box?.D ? box.D.findIndex(test) : -1; if (i >= 0) { $('#wayTo').value = i; if (box.from != null) wayShow(box.from, box.note); else $('#wayOut').innerHTML = `<p class="hint">Ziel: <b>${esc(box.D[i].name)}</b>. Sag der App noch, wo du bist.</p>`; }
  $('#way')?.scrollIntoView();
}
function wayShow(from, note = '') {
  const box = $('#waybox'), N = box?.N; if (!N) return; box.from = from; box.note = note;
  const dest = box.D[+$('#wayTo').value], to = dest.targets.filter(v => v !== from), li = LI[box.rid];
  if (!to.length) { $('#wayOut').innerHTML = `${note}<p class="hint">Da bist du schon.</p>`; return; }
  // Lifte und Pisten, die laut Skigebiet heute zu sind, meidet die Route (nur mit frischem Stand)
  const st = statusOf(N, li), closed = st.closed;
  let r = findRoute(N, from, to, closed), viaClosed = false;
  if (!r && closed.size) { r = findRoute(N, from, to); viaClosed = !!r; }
  const out = $('#wayOut');
  if (!r) { out.innerHTML = `${note}<p class="hint">Kein Weg über Pisten gefunden. Entweder fehlt in den Kartendaten ein Stück, oder du musst hier den Skibus nehmen.</p>`; return; }
  const S2 = r.steps.map(s => stepText(N, s)), lifts = S2.filter(x => x.lift).map(x => x.lift);
  const used = r.steps.filter(s => s.k === 1).map(s => s.f), unknown = used.filter(f => !st.known.has(f)).map(f => N.f[f][1] || 'Lift');
  out.innerHTML = `${note}<p style="margin-top:14px"><b class="hi">Etwa ${Math.max(1, Math.round(r.sec / 60))} Minute${r.sec < 90 ? '' : 'n'}</b> ${dest.car ? `bis zum Auto an der Talstation ${esc(dest.car)}` : `bis ${esc(dest.kind === 'Pisten' ? 'zur Piste ' + dest.name : dest.park ? 'zum Park ' + dest.name : dest.name)}`}</p>${dest.rough ? '<p class="hint">Die Lage des Parks kennt die App nur ungefähr. Folge am Ende der Beschilderung.</p>' : dest.off > 120 ? `<p class="hint">Der Park ist in der Karte nicht ganz angebunden. Die Route endet rund ${Math.round(dest.off / 50) * 50} m davor, dann nach der Beschilderung.</p>` : ''}
    <ol class="way">${S2.map(x => `<li><span class="ic">${x.icon}</span><span>${esc(x.text)}${x.diff ? ` <i class="tag t-${x.diff === 'Skiroute' ? 'route' : x.diff}">${x.diff}</i>` : ''}</span><small>${x.min} Min</small></li>`).join('')}</ol>
    <div class="mapbox tall" id="waymap">${sketch(N, r, from)}</div><button class="more" data-act="follow">📍 Meinen Standort auf der Karte zeigen</button>
    ${viaClosed ? `<p class="hint"><b>Heute ist laut Skigebiet kein offener Weg dorthin bekannt.</b> Die Route nutzt Gesperrtes: ${esc([...new Set(r.all.filter(s => closed.has(s.f)).map(s => N.f[s.f][1] || (N.f[s.f][0] === 'l' ? 'ein Lift' : 'eine Piste')))].join(', '))}. Frag am Lift oder fahr mit einer Bahn ins Tal.</p>` : ''}
    <p class="sub" style="font-size:13.5px;margin-top:8px">${st.known.size ? `${closed.size && !viaClosed ? 'Was laut Skigebiet heute zu ist, ist schon umfahren. ' : ''}${unknown.length ? `Unklar ist der Stand bei: ${esc([...new Set(unknown)].join(', '))}. ` : used.length ? 'Alle Lifte auf dem Weg sind laut Skigebiet offen. ' : ''}` : `Ob ${lifts.length ? 'diese Lifte' : 'alle Pisten'} heute offen sind, weiß die App für dieses Gebiet nicht. `}Pisten können trotzdem gesperrt sein: Schau im ${li?.url ? `<a href="${esc(li.url)}" target="_blank" rel="noopener">Liftstatus des Skigebiets</a>` : 'Pistenplan des Skigebiets'} nach. Grundlage sind Karten von OpenStreetMap${N.q[0] < .9 ? ', die in diesem Gebiet Lücken haben' : ''}. Zeiten sind grob geschätzt.</p>`;
  wayMap(box.rid, r, N);
}
// Weg im 3D-Gelände. Klappt die Karte nicht (kein Netz), bleibt die Skizze stehen.
let follow = null; const unfollow = () => { if (follow != null) navigator.geolocation.clearWatch(follow); follow = null; };
async function wayMap(rid, r, N) {
  unfollow(); const el = $('#waymap'), old = el.innerHTML;
  try {
    const F = await loadArea(rid); if (!el.isConnected) return; explore.closeMaps($('#wayOut')); explore.closeMaps();
    el.innerHTML = ''; const m = await explore.openMap(el, { center: [N.n[r.end][1], N.n[r.end][0]], zoom: 12, embed: true }, () => wayMap(rid, r, N)); if (!m) return; el.map = m; m._stop = unfollow;
    showRuns(m, F); showWay(m, rounds.lines(N, r.all));
  } catch (x) { console.warn(x); if (el.isConnected) el.innerHTML = old; }
}
function wayFollow(b) {
  const m = $('#waymap')?.map; if (!m || !navigator.geolocation) { b.textContent = 'Dafür braucht es die Karte und deinen Standort'; return; }
  if (follow != null) { unfollow(); showMe(m, null); b.textContent = '📍 Meinen Standort auf der Karte zeigen'; return; }
  b.textContent = 'Standort wird bestimmt …';
  follow = navigator.geolocation.watchPosition(p => { if (!alive(m)) return unfollow(); const c = [p.coords.longitude, p.coords.latitude]; showMe(m, c); m.easeTo({ center: c, zoom: Math.max(m.getZoom(), 14.5), duration: 800 }); b.textContent = 'Standort läuft mit. Antippen zum Ausschalten'; }, () => { unfollow(); b.textContent = 'Standort nicht erlaubt'; }, { enableHighAccuracy: true, maximumAge: 5000 });
}
function wayGps() {
  const box = $('#waybox'), N = box?.N; if (!N) return; const out = $('#wayOut');
  if (!navigator.geolocation) { out.innerHTML = '<p class="hint">Dein Gerät gibt keinen Standort heraus. Wähle oben eine Hütte oder Bergstation.</p>'; return; }
  out.innerHTML = '<p class="sub" style="margin-top:12px">Standort wird bestimmt …</p>';
  navigator.geolocation.getCurrentPosition(p => {
    const n = nearest(N, [p.coords.latitude, p.coords.longitude]);
    if (n.d > 1500) { out.innerHTML = `<p class="hint">Du bist gerade nicht in diesem Skigebiet (${(n.d / 1000).toFixed(0)} km entfernt). Zum Ausprobieren wähle oben eine Hütte oder Bergstation.</p>`; return; }
    wayShow(n.v, n.d > 150 ? `<p class="hint">Dein Standort liegt ${Math.round(n.d)} m neben der nächsten Piste, die Route startet dort.</p>` : '');
  }, () => { out.innerHTML = '<p class="hint">Standort nicht erlaubt. Das änderst du unter Einstellungen, Datenschutz, Ortungsdienste. Oder wähle oben eine Hütte oder Bergstation.</p>'; }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}

const ICON = { home: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.500l1.200-6L3.300 9.300l6.100-.7z"/>', karte: '<path d="M3 19l6-11 4 6.500 2.500-3.500L21 19z"/>', ski: '<path d="M5 4l12 16M9 3l11 15M4 20.500c5 1 11 .5 16-1.500"/>', profil: '<circle cx="12" cy="8" r="4"/><path d="M4 20.500c.8-4.300 4-6.500 8-6.500s7.200 2.200 8 6.500z"/>' };
const TABS = { home: 'Empfehlung', karte: 'Karte', ski: 'Go Skiing', profil: 'Profil' };
function route() {
  const D = dates(); if (!D.includes(S.date)) S.date = D[1] || D[0];
  const id = decodeURIComponent(location.hash.slice(1)), [tab, focus] = id.split(':'), page = tab === 'karte' || tab === 'ski' || tab === 'profil' ? tab : id ? 'detail' : 'home'; if (page !== 'detail') TAB = page;
  if ($('#round').open) $('#round').close(); explore.closeMaps(); unfollow();
  for (const [el, on] of [['#home', page === 'home'], ['#detail', page === 'detail'], ['#map', page === 'karte'], ['#go', page === 'ski'], ['#profil', page === 'profil']]) { $(el).hidden = !on; if (!on && el !== '#home') $(el).innerHTML = ''; }
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button data-tab="${k}" ${k === TAB ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${t}</button>`).join('');
  if (page === 'karte') { scrollTo(0, 0); return explore.mapTab($('#map'), focus); }
  if (page === 'ski') { scrollTo(0, 0); return goski.goTab($('#go'), focus); }
  if (page === 'profil') { scrollTo(0, 0); return profil.tab($('#profil')); }
  if (!W && !id.startsWith('g-')) { const el = $(page === 'home' ? '#home' : '#detail'); el.innerHTML = bootErr ? '<p class="load">Das Wetter konnte nicht geladen werden.<br><br><button class="btn" data-act="reload">Nochmal versuchen</button></p>' : `<p class="load">Wetter für ${RESORTS.length} Skigebiete wird geladen …</p>`; return; }
  if (page === 'home') { home(); scrollTo(0, route.y || 0); return; }
  if (id.startsWith('g-')) { scrollTo(0, 0); return explore.areaPage($('#detail'), id.slice(2)); }
  detail(id); scrollTo(0, 0); if (route.to) { document.getElementById(route.to)?.scrollIntoView(); route.to = null; }
}
const back = { esc, S, W: () => W, watch: () => WATCH, LOGO, hm, foot: () => foot(), dates, count: RESORTS.length, score: (id, d) => { const r = RESORTS.find(x => x.id === id), x = W?.by[id]?.[d]; return r && x ? sc(r, x, d, S.pref).score : null; } };
explore.setup(back); goski.setup(back); profil.setup(back);

function settings() {
  const opt = v => [60, 90, 120, 150, 180, 210, 240, 300].map(m => `<option value="${m}" ${m === v ? 'selected' : ''}>${hm(m)}</option>`).join('');
  const el = $('#settings');
  el.innerHTML = `<h2>Anfahrt</h2><label for="q">Startort, aktuell ${esc(S.start.name)}</label><input id="q" type="search" placeholder="z. B. Murnau" autocomplete="off"><div id="found"></div>
  <label for="m1">Höchstens bei einem Tag</label><select id="m1">${opt(S.max1)}</select><label for="mN">Höchstens bei mehreren Tagen</label><select id="mN">${opt(S.maxN)}</select>
  <h2 style="margin-top:22px">Deine Saisonkarte</h2><label for="own">Dann zeigt die App, wo du ohne Tageskarte fährst</label><select id="own"><option value="">Keine</option>${Object.entries(PASSES).filter(([k]) => k !== 'ziller').map(([k, p]) => `<option value="${k}" ${k === S.own ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
  <div class="passes">${Object.values(PASSES).map(p => `<p><b>${esc(p.name)}</b>${p.price ? ` · ${euro(p.price[0])}, Jugend ${euro(p.price[1])}, Kind ${euro(p.price[2])}` : ''}<br><span class="sub">${esc(p.info)} <a href="${esc(p.url)}" target="_blank" rel="noopener">Mehr</a></span></p>`).join('')}</div>
  <h2 style="margin-top:22px">Farben zum Ausprobieren</h2><div class="colors">${[['c1', 'Hauptfarbe'], ['c2', 'Zweitfarbe'], ['c3', 'Akzent']].map(([k, n]) => `<label>${n}<input type="color" data-color="${k}" value="${({ ...COLORS, ...store.get('colors', {}) })[k]}"></label>`).join('')}</div>
  <div class="btns"><button class="btn" data-act="resetColors">Farben zurücksetzen</button><button class="btn p" data-act="close">Fertig</button></div>`;
  el.querySelectorAll('[data-color]').forEach(i => { i.oninput = () => { store.set('colors', { ...store.get('colors', {}), [i.dataset.color]: i.value }); paint(); }; });
  let t, seq = 0;
  $('#q').oninput = e => { clearTimeout(t); const q = e.target.value.trim(), n = ++seq; if (q.length < 3) { $('#found').innerHTML = ''; return; }
    t = setTimeout(async () => { let H; try { const f = await searchPlace(q); H = f.length ? f.map((p, i) => `<button data-place="${i}">${esc(p.name)}<small>${esc(p.sub)}</small></button>`).join('') : '<p class="hint">Nichts gefunden. Versuch es mit dem Ortsnamen statt der Postleitzahl.</p>'; if (n === seq) S.found = f; } catch { H = '<p class="hint">Ortssuche gerade nicht erreichbar.</p>'; } if (n === seq) $('#found').innerHTML = H; }, 350); };
  $('#m1').onchange = e => { S.max1 = +e.target.value; store.set('max1', S.max1); };
  $('#own').onchange = e => { S.own = e.target.value; store.set('own', S.own); };
  $('#mN').onchange = e => { S.maxN = +e.target.value; store.set('maxN', S.maxN); };
  el.onclose = route; if (!el.open) el.showModal();
}
async function drive() { try { DR = await loadDrive(S.start); driveErr = false; } catch { DR = null; driveErr = true; } }
// Karte und Tabs gehen sofort auf. Wetter und Fahrzeiten kommen nach, kein Dienst darf die App aufhalten
let bootErr = false;
async function boot(force) {
  const first = !W; bootErr = false; if (first) route();
  const max = (p, ms, x) => Promise.race([p, new Promise(ok => setTimeout(ok, ms, x))]);
  try { [W, AV, LI] = await Promise.all([loadWeather(force), max(loadAvalanche(), 6000, {}), max(loadLifts(), 6000, {}), max(drive(), 7000), max(syncWatch(), 3000)]); }
  catch (e) { console.warn(e); bootErr = true; }
  const here = location.hash.slice(1).split(':')[0];
  if (here === 'karte') return explore.repaint(); // offene Karte stehen lassen, nur neu einfärben
  if (first || !here) route(); // laufendes Navi oder Go Skiing nicht unterbrechen
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const { pref, date, open, act, place } = b.dataset;
  if (pref) { S.pref = pref; store.set('pref', pref); home(); }
  else if (b.dataset.mix) { S.mix = b.dataset.mix; store.set('mix', S.mix); home(); }
  else if (act === 'pall') { S.pall = !S.pall; home(); }
  else if (act === 'share') share(b);
  else if (date) { S.date = date; home(); }
  else if (b.dataset.tab) { if (TAB === 'home' && !location.hash) route.y = scrollY; location.hash = b.dataset.tab === 'home' ? '' : b.dataset.tab; }
  else if (b.dataset.big) location.hash = 'karte:' + b.dataset.big;
  else if (act === 'follow') wayFollow(b);
  else if (open) { if (!location.hash) route.y = scrollY; route.to = b.dataset.to; location.hash = open; }
  else if (place) { S.start = S.found[+place]; store.set('start', S.start); $('#found').innerHTML = '<p class="hint">Fahrzeiten werden berechnet …</p>'; await drive(); PD = null; parkLoading = null; $('#settings').close(); }
  else if (act === 'back') location.hash = TAB === 'home' ? '' : TAB;
  else if (act === 'gps') wayGps();
  else if (act === 'less') { S.days--; home(); } else if (act === 'plus') { S.days++; home(); }
  else if (act === 'all') { S.all = !S.all; home(); } else if (act === 'settings') settings();
  else if (act === 'watch') { if (!isWatched()) await saveWatch(); watchDialog(); }
  else if (act === 'unwatch') { await push.clearWatch(); WATCH = null; watchDialog(SUB ? 'Morgen früh kommt noch eine letzte Mitteilung, dann ist Ruhe.' : ''); }
  else if (act === 'subscribe') { try { SUB = await push.subscribe(); watchDialog(); } catch (x) { watchDialog(x.message === 'denied' ? 'Mitteilungen sind nicht erlaubt. Das änderst du unter Einstellungen, Mitteilungen, Better Ski.' : 'Das hat nicht geklappt. Prüf deine Verbindung und versuch es nochmal.'); } }
  else if (act === 'copy') { const c = $('#code'); c.select(); try { await navigator.clipboard.writeText(c.value); b.textContent = 'Kopiert'; } catch { b.textContent = 'Bitte von Hand kopieren'; } }
  else if (act === 'resetColors') { store.set('colors', {}); paint(); settings(); }
  else if (act === 'close') $('#settings').close(); else if (act === 'reload') { b.textContent = 'Lädt …'; boot(true); }
});
addEventListener('hashchange', route);
async function syncWatch() { WATCH = (await push.getWatch()) || null; SUB = await push.currentSub().catch(() => null); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && W && Date.now() - W.at > 3600e3) boot(); });
push.register();
goski.resume();
boot();

// Profil: Bild, Name, Saison, Freunde und Rangliste. Alles liegt auf dem Gerät. Freunde tauschen ihren Stand per Code aus, einen Server gibt es (noch) nicht.
import { dbGet, dbSet } from './db.js';
import { season, seasonOf } from './track.js';
import { days, facts, badges } from './goski.js';
import { closeMaps } from './explore.js';
import { fmt } from './core.js';
import { iso } from './api.js';

const de = x => x.toLocaleString('de-DE'); let X, metric = 'days', demo = false; export const setup = c => { X = c; };
const FIELDS = ['days', 'km', 'hm', 'areas', 'sunH', 'steep', 'top', 'runs'], MAX = [366, 2e4, 4e6, 800, 2e3, 70, 150, 2e4];
export function totals(D) { const s = season(D); return { days: s.days, km: s.km, hm: s.hm, areas: s.areas, sunH: s.sunH, steep: s.steep?.steep?.deg || 0, top: s.fast?.top || 0, runs: s.runs }; }
const RANK = { days: ['Skitage', v => de(v)], km: ['Kilometer', v => de(v) + ' km'], hm: ['Höhenmeter', v => de(v)], top: ['Tempo', v => v + ' km/h'], sunH: ['Sonne', v => de(v) + ' Std.'], areas: ['Gebiete', v => de(v)], steep: ['Steilstes Stück', v => v + '°'] };

// Freundescode: Name und Saisonsummen, kein Standort, kein Bild
export function encode(p, S, t, at = Date.now()) { return 'BSF1.' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([p.id, p.name, S, ...FIELDS.map(k => t[k]), at])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export function decode(text) {
  const c = String(text).match(/BSF1\.([\w-]+)/)?.[1]; if (!c) return null;
  try {
    const [id, name, S, ...v] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(c.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)))), at = v[FIELDS.length];
    if (!/^[a-z0-9]{6,16}$/.test(id) || typeof name !== 'string' || !name.trim() || !/^\d{4}\/\d\d$/.test(S) || !Number.isFinite(at)) return null;
    const t = {}; for (const [i, k] of FIELDS.entries()) { if (!Number.isFinite(v[i]) || v[i] < 0 || v[i] > MAX[i]) return null; t[k] = v[i]; }
    return { id, name: name.trim().slice(0, 20), season: S, t, at: Math.min(at, Date.now()) };
  } catch { return null; }
}
const DEMO = [['Mia', [9, 312.4, 41200, 6, 21.5, 31, 68, 118]], ['Jonas', [12, 268, 35800, 4, 14, 28, 74, 96]], ['Lea', [5, 171.2, 22900, 5, 17.5, 34, 59, 61]]].map(([name, v], i) => ({ id: 'demo' + i, name, demo: true, t: Object.fromEntries(FIELDS.map((k, j) => [k, v[j]])) }));

const face = (p, big) => `<span class="face${big ? ' big' : ''}">${p.pic ? `<img src="${X.esc(p.pic)}" alt="">` : X.esc((p.name || '?').trim().charAt(0).toUpperCase() || '?')}</span>`;
// Bild quadratisch zuschneiden und verkleinern. Dabei fallen auch Ort und Zeit aus dem Foto weg.
async function shrink(file) {
  const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); const s = Math.min(i.naturalWidth, i.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 240; c.getContext('2d').drawImage(i, (i.naturalWidth - s) / 2, (i.naturalHeight - s) / 2, s, s, 0, 0, 240, 240); return c.toDataURL('image/jpeg', .85); } finally { URL.revokeObjectURL(u); }
}
function ranking(me, F, S) {
  const L = [me, ...(demo ? DEMO : F.map(f => ({ ...f, t: f.season === S ? f.t : totals([]) })))].sort((a, b) => b.t[metric] - a.t[metric]), show = RANK[metric][1];
  const place = x => L.findIndex(y => y.t[metric] === x.t[metric]) + 1;
  return `<div class="mapchips">${Object.entries(RANK).map(([k, [n]]) => `<button class="chip" data-pf="m:${k}" aria-pressed="${k === metric}">${n}</button>`).join('')}</div>
    <div class="list" style="margin-top:10px">${L.map(x => `<div class="row rank${x.me ? ' me' : ''}"><span class="num">${place(x)}</span>${face(x)}<span><b>${X.esc(x.name)}${x.me ? ' (du)' : ''}</b>${x.at && !x.me ? `<small>Stand ${fmt(iso(new Date(x.at)), { day: 'numeric', month: 'numeric' })}</small>` : ''}</span><b class="num">${show(x.t[metric])}</b></div>`).join('')}</div>
    ${demo ? '<p class="sub note">Das sind erfundene Beispielfreunde. <button class="lnk" data-pf="demo">Ausblenden</button></p>' : ''}
    ${metric === 'top' ? '<p class="sub note">Höchster Schnitt über 10 Sekunden, gemessen mit GPS. Bitte fahr nur so schnell, dass du sicher anhalten kannst.</p>' : ''}`;
}

export async function tab(root, note = '') {
  closeMaps(); let [p, F, D] = await Promise.all([dbGet('prof').catch(() => null), dbGet('friends').catch(() => null), days()]); F ||= []; if (root.hidden) return;
  const S = seasonOf(iso(new Date())), N = D.map((d, i) => ({ ...d, i })).filter(d => seasonOf(d.date) === S), t = totals(N), s = season(N), old = D.length - N.length;
  const head = `<header><h1>${X.LOGO}</h1><span class="tagt">Testversion</span></header>`;
  const editor = () => { let pic = p?.pic || '';
    root.innerHTML = `${head}<h3>${p ? 'Profil bearbeiten' : 'Leg dein Profil an'}</h3><div class="card pform"><label class="pic" for="pfpic"><span id="pfface">${face({ name: p?.name, pic }, true)}</span><span class="lnk">Bild auswählen</span></label><input id="pfpic" type="file" accept="image/*" hidden>
      <label for="pfname">Nutzername</label><input id="pfname" type="text" maxlength="20" autocomplete="off" placeholder="z. B. Pistenfuchs" value="${X.esc(p?.name || '')}"><p class="hint" id="pferr" hidden></p>
      <div class="btns"><button class="btn p" data-pf="save">Speichern</button>${p ? '<button class="btn" data-pf="cancel">Abbrechen</button>' : ''}</div></div>
      <p class="sub note">Name und Bild bleiben auf diesem iPhone. Deine Freunde sehen deinen Namen und deine Saisonwerte erst, wenn du ihnen deinen Code schickst.</p>`;
    const err = m => { const e = root.querySelector('#pferr'); e.textContent = m; e.hidden = !m; };
    root.querySelector('#pfpic').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { pic = await shrink(f); root.querySelector('#pfface').innerHTML = face({ pic }, true); err(''); } catch { err('Dieses Bild lässt sich nicht öffnen. Nimm bitte ein anderes.'); } };
    editor.save = async () => { const name = root.querySelector('#pfname').value.trim(); if (!name) return err('Bitte gib einen Nutzernamen ein.');
      const id = p?.id || Array.from(crypto.getRandomValues(new Uint8Array(10)), x => 'abcdefghijklmnopqrstuvwxyz012345'[x & 31]).join('');
      try { await dbSet('prof', { id, name, pic }); } catch { return err('Speichern hat nicht geklappt. Versuch es nochmal.'); } tab(root); };
  };
  if (!p) editor(); else {
    const all = {}; for (const d of N) for (const b of badges(d)) all[b] = (all[b] || 0) + 1; const code = encode(p, S, t);
    root.innerHTML = `${head}<div class="hero phead">${face(p, true)}<div><small>Saison ${S}</small><h2>${X.esc(p.name)}</h2><small>${t.days === 1 ? '1 Skitag' : `${t.days} Skitage`} · ${de(t.km)} km Abfahrt</small></div><button class="lnk" data-pf="edit">Bearbeiten</button></div>${note ? `<p class="hint" role="status">${X.esc(note)}</p>` : ''}
      <h3>Rangliste</h3>${F.length || demo ? ranking({ ...p, me: true, t }, F, S) : `<div class="card"><p>Miss dich mit deinen Freunden: Skitage, Kilometer, Tempo und mehr.</p><button class="lnk" data-pf="demo">Beispiel ansehen</button></div>`}
      <h3>Freunde</h3><div class="card"><p><b>1.</b> Schick deinem Freund deinen Code. <b>2.</b> Er fügt ihn hier in seiner App ein und schickt dir seinen.</p><div class="btns"><button class="btn p" data-pf="share">Meinen Code verschicken</button></div>
        <label for="pfcode">Code von einem Freund</label><input id="pfcode" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nachricht mit BSF1… hier einfügen"><div class="btns"><button class="btn" data-pf="add">Freund hinzufügen</button></div>
        <p class="sub note">Die Werte aktualisieren sich noch nicht von selbst. Für den neuen Stand schickt ihr euch einfach wieder den Code.</p>
        ${F.map((f, i) => `<div class="fr">${face(f)}<b>${X.esc(f.name)}</b><button class="lnk" data-pf="del:${i}">Entfernen</button></div>`).join('')}</div>
      <h3>Deine Saison ${S}</h3>${N.length ? facts([['Skitage', s.days], ['Abfahrt', de(s.km) + ' km'], ['Höhenmeter bergab', de(s.hm)], ['Skigebiete', s.areas], ['In der Sonne', de(s.sunH) + ' Std.'], ['Steilstes Stück', t.steep ? t.steep + '°' : '–', s.steep?.name], ['Schnellste 10 Sekunden', t.top + ' km/h', s.fast?.name], ['Abfahrten', s.runs]]) : '<div class="card">Noch kein Skitag aufgezeichnet. Starte am Berg unter „Go Skiing“, dann landet er hier.</div>'}
      ${Object.keys(all).length ? `<h3>Auszeichnungen</h3><div class="card">${Object.entries(all).map(([b, n]) => `<p>${b}${n > 1 ? ` <span class="sub">${n}-mal</span>` : ''}</p>`).join('')}</div>` : ''}
      ${D.length ? `<h3>Deine Skitage</h3><div class="list">${D.map((d, i) => `<button class="row" data-pf="day:${i}"><span></span><span><b>${X.esc(d.name)}</b><small>${fmt(d.date, { weekday: 'short', day: 'numeric', month: 'numeric', ...(old ? { year: '2-digit' } : {}) })} · ${d.runs} Abfahrten · ${de(d.hm)} Hm</small></span><span class="num">${de(d.km)} km</span></button>`).reverse().join('')}</div>` : ''}
      <p class="sub note">Dein Profil und deine Skitage liegen nur auf diesem iPhone. Wenn du die App löschst, sind sie weg.</p>`;
    editor.code = code;
  }
  root.onclick = async e => {
    const b = e.target.closest('[data-pf]'); if (!b) return; const [a, v] = b.dataset.pf.split(':');
    if (a === 'edit') { editor(); scrollTo(0, 0); } else if (a === 'cancel') tab(root); else if (a === 'save') editor.save();
    else if (a === 'day') location.hash = 'ski:' + v;
    else if (a === 'm' || a === 'demo') { if (a === 'm') metric = v; else demo = !demo; const y = scrollY; await tab(root); scrollTo(0, y); }
    else if (a === 'share') { const text = `Mein Stand bei Better Ski. Kopiere diese Nachricht und füge sie in der App unter Profil ein: ${editor.code}`; try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); b.textContent = 'Kopiert'; } } catch (x) { if (x.name !== 'AbortError') b.textContent = 'Teilen hat nicht geklappt'; } }
    else if (a === 'add') { const f = decode(root.querySelector('#pfcode').value), y = scrollY; let m;
      if (!f) m = 'Das ist kein gültiger Freundescode. Kopiere am besten die ganze Nachricht.'; else if (f.id === p.id) m = 'Das ist dein eigener Code. Den braucht dein Freund.';
      else { const i = F.findIndex(x => x.id === f.id); if (i >= 0 && F[i].at > f.at) m = `Von ${f.name} hast du schon einen neueren Stand.`; else { if (i >= 0) F[i] = f; else F.push(f); demo = false; try { await dbSet('friends', F); m = i >= 0 ? `${f.name} ist auf dem neuesten Stand.` : `${f.name} ist jetzt in deiner Rangliste.`; } catch { m = 'Speichern hat nicht geklappt. Versuch es nochmal.'; } await tab(root, m); return scrollTo(0, 0); } }
      let h = root.querySelector('#pfmsg'); if (!h) { h = document.createElement('p'); h.id = 'pfmsg'; h.className = 'hint'; root.querySelector('#pfcode').after(h); } h.textContent = m; scrollTo(0, y); }
    else if (a === 'del') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich entfernen?'; } else { const y = scrollY; F.splice(+v, 1); await dbSet('friends', F); await tab(root); scrollTo(0, y); } }
  };
}

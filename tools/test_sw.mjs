// Stellt Apples Regeln nach: showNotification ohne gültiges "navigate" wird abgelehnt, nach 10 s ist Schluss.
const H = {}, shown = [], scope = 'https://nxcolas77.github.io/skitag/';
globalThis.self = globalThis; self.location = new URL(scope + 'sw.js'); self.skipWaiting = () => {}; self.addEventListener = (t, f) => { H[t] = f; };
self.registration = { scope, showNotification: async (title, o) => { new URL(o.navigate); shown.push({ title, ...o }); } };
const kv = new Map(), rq = result => ({ result });
globalThis.indexedDB = { open() { const r = { result: { close() {}, transaction() { const t = { objectStore: () => ({ get: k => rq(kv.get(k)), put: (v, k) => rq(kv.set(k, v)), delete: k => rq(kv.delete(k)) }) }; setTimeout(() => t.oncomplete()); return t; } } }; setTimeout(() => r.onsuccess()); return r; } };
const real = fetch; let mode = 'ok';
globalThis.fetch = (u, o) => mode === 'haengt' ? new Promise(() => {}) : real(new URL(u, scope), o);
await import('../sw.js');
const { iso, addDays } = await import('../api.js');
const fire = async title => { let p; const t = Date.now(); H.push({ data: null, notification: { title }, waitUntil: x => { p = x; } }); await p; const n = shown.at(-1); console.log(`T ${mode} ${Date.now() - t} ms: ${n.title} / ${n.body}`); return [n, Date.now() - t]; };
const ok = (c, m) => { if (!c) { console.log('FEHLER ' + m); process.exit(1); } };
kv.set('watch', { date: addDays(iso(new Date()), 1), days: 1, pref: 'piste', max: 150, drive: null, auto: false, last: null });
let [n] = await fire('Better Ski-Test'); ok(n.title.startsWith('Test: ') && /Punkte/.test(n.body), 'Test ohne Empfehlung'); ok(!kv.get('watch').last, 'Test darf nichts speichern');
[n] = await fire('Better Ski'); ok(/Punkte/.test(n.body) && kv.get('watch').last, 'Empfehlung nicht gespeichert');
mode = 'haengt'; let ms; [n, ms] = await fire('Better Ski-Test'); ok(/Grund: Zeit/.test(n.body) && ms < 9000, 'zu langsam'); console.log('T alles ok'); process.exit(0);

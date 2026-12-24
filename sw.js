// Hintergrunddienst: bekommt morgens ein leeres Wecksignal und rechnet die Empfehlung auf dem Gerät aus
import { loadWeather, loadAvalanche, loadLifts } from './api.js';
import { notice } from './core.js';
import { dbGet, dbSet, dbDel } from './db.js';

const FALLBACK = { title: 'Better Ski', body: 'Neue Prognose ist da. Schau kurz in die App.' };
async function compute() {
  const watch = await dbGet('watch');
  const [W, AV, LI] = watch ? await Promise.all([loadWeather(true), loadAvalanche(), loadLifts()]) : [];
  return notice(watch, { W, AV, LI });
}
async function work(test) {
  let why = ''; // Grund nur in der Testnachricht zeigen
  const late = new Promise(r => setTimeout(() => { why ||= 'Zeit abgelaufen'; r(null); }, 7000)); // Apple bricht nach 10 s ab
  const n = await Promise.race([compute().catch(x => { why = String(x).slice(0, 120); return null; }), late]);
  await self.registration.showNotification((test ? 'Test: ' : '') + (n || FALLBACK).title, { body: n ? n.body : FALLBACK.body + (test ? ` (Grund: ${why})` : ''), navigate: self.registration.scope, /* Pflicht bei Apple */ icon: 'icon-180.png', tag: 'skitag', lang: 'de', data: { url: self.registration.scope } });
  if (n && !test) {
    if (n.watch) await dbSet('watch', n.watch); else await dbDel('watch');
    if (n.stop) { const s = await self.registration.pushManager.getSubscription(); await s?.unsubscribe(); }
  }
  return n;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => { let test = /-Test$/.test(e.notification?.title || ''); try { test ||= !!e.data.json().test; } catch { /* Apple liefert statt data evtl. nur notification */ } e.waitUntil(work(test)); });
self.addEventListener('message', e => { if (e.data === 'probe') e.waitUntil(compute().then(n => e.ports[0].postMessage(n), x => e.ports[0].postMessage({ error: String(x) }))); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow(self.registration.scope)));
});
// Eigene Dateien immer beim Server auf Neuerungen prüfen, sonst bleibt nach einem Update bis zu 10 Minuten Altes liegen
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.destination === 'worker' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(() => fetch(e.request)));
});

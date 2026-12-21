// Skitag merken und Mitteilungen einrichten
import { dbGet, dbSet, dbDel } from './db.js';
const KEY = 'BMCQ5UdC-dfJYCh8-elI-ZHidnADVjg6Obfflhuh5u5Dsc1IFUttuWrfvNwZB4dO9Ap90NpcFCCGy7CMuf4JiBc'; // öffentlicher Teil, darf im Code stehen
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const register = () => 'serviceWorker' in navigator ? navigator.serviceWorker.register('sw.js', { type: 'module', updateViaCache: 'none' }).catch(() => null) : null;
export const getWatch = () => dbGet('watch').catch(() => null);
export const setWatch = w => dbSet('watch', w);
export const clearWatch = () => dbDel('watch');
export async function currentSub() { if (!supported()) return null; const r = await navigator.serviceWorker.getRegistration(); return (await r?.pushManager.getSubscription()) || null; }
// Muss direkt aus einem Tipp heraus aufgerufen werden
export async function subscribe() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('denied');
  const r = await navigator.serviceWorker.ready;
  return (await r.pushManager.getSubscription()) || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(KEY) });
}
export const code = sub => 'SKI1.' + btoa(JSON.stringify(sub)).replace(/=+$/, '');

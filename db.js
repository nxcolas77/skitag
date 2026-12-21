// Kleiner Speicher, den App und Hintergrunddienst teilen (localStorage gibt es dort nicht)
const open = () => new Promise((ok, no) => { const r = indexedDB.open('skitag', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const d = await open(); try { return await new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const dbGet = k => run('readonly', s => s.get(k));
export const dbSet = (k, v) => run('readwrite', s => s.put(v, k));
export const dbDel = k => run('readwrite', s => s.delete(k));

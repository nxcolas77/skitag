// Liftbetrieb in der Hauptsaison: erste Bergfahrt an der Talstation und Ende des Skibetriebs.
// sure: laut offizieller Seite des Skigebiets (Stand CHECKED). Sonst übliche Zeit, nicht bestätigt.
// st: abweichende Zeiten einzelner Talstationen (Namen wie in resorts.js access).
export const CHECKED = '2026-12-22';
export const HOURS = {
  '99cef648d8': { from: '7:30', to: '16:00', sure: 1, st: { '8er Jet': '8:15' } },
  '0e7ba1fd10': { from: '8:30', to: '16:00', st: { 'Ahornbahn': '7:30' } },
  'fd2502303c': { from: '8:15', to: '16:30', sure: 1 },
  'bbbfaa2781': { from: '8:30', to: '16:30', sure: 1 },
  '1eeb56a801': { from: '8:30', to: '16:00' },
  '37ee9c6ba5': { from: '8:30', to: '16:00' },
  '337c8cd2d6': { from: '8:30', to: '16:00', sure: 1 },
  '180faeea32': { from: '8:30', to: '16:00' },
  '78e5f98d85': { from: '8:30', to: '16:00' },
  'f94a892361': { from: '8:45', to: '16:00' },
  '99f28adeac': { from: '8:30', to: '16:00', sure: 1 },
  'a12bb085d8': { from: '9:00', to: '16:00', sure: 1 },
  '4d065e674f': { from: '8:30', to: '16:00' },
  '0eb3f50550': { from: '8:30', to: '16:00' },
  'e587928ea7': { from: '8:30', to: '16:00', sure: 1, st: { 'Komperdellbahn': '8:15' } },
  '3b83b24cb8': { from: '8:00', to: '16:30', sure: 1 },
  'd5a7de3062': { from: '8:30', to: '16:00' },
  '9e8a091097': { from: '8:30', to: '16:30', sure: 1 },
  'fa473fa12a': { from: '8:30', to: '16:30', sure: 1 },
  'd98cdd6d5e': { from: '8:30', to: '16:20', sure: 1 },
  '8a5063e324': { from: '8:30', to: '16:30', sure: 1 },
  'a4ab6152ad': { from: '8:30', to: '16:30', sure: 1 },
  '1fd29b0215': { from: '8:15', to: '16:15', sure: 1 },
  '3768b8c925': { from: '8:15', to: '16:30', sure: 1 },
};
const min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// Liftstart in Minuten ab Mitternacht für ein Gebiet und (optional) die gewählte Talstation
export function liftStart(id, stationName) {
  const h = HOURS[id] || { from: '8:30', to: '16:00' }, t = h.st?.[stationName] || h.from;
  return { min: min(t), text: t, to: h.to, sure: !!h.sure };
}

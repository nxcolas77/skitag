// Nachtskifahren unter Flutlicht. days: Wochentage (0 = Sonntag), end: letzter Tag (MM-TT), ungefähr laut Skigebiet.
export const NIGHT = {
  'd98cdd6d5e': { days: [4, 5], from: '18:30', to: '21:30', end: '03-05', run: 'Stümpfling-Abfahrt', price: [26, 23, 17],
    note: 'Wer am selben Tag schon einen Skipass hat, zahlt weniger. Nicht im Alpen Plus Saisonskipass enthalten. Endet spätestens Anfang März.',
    url: 'https://www.alpenbahnen-spitzingsee.de/de/nachtskilauf.html' },
};

// Gibt es an diesem Tag Flutlicht? Saison grob Mitte Dezember bis zum Ende laut Skigebiet.
export function nightOn(id, date) {
  const n = NIGHT[id]; if (!n) return null;
  const md = date.slice(5), wd = new Date(date + 'T12:00').getDay();
  return n.days.includes(wd) && (md >= '12-15' || md <= n.end) ? n : null;
}

// Abendwetter grob einordnen: Regen, Sturm und starke Kälte sind die Spaßbremsen, leichter Schneefall ist schön
export function nightRate(e) {
  if (!e || e.temp == null) return null;
  const minus = [], plus = [];
  if (e.rain >= 1) minus.push('Regen'); else if (e.snow >= 4) minus.push('starker Schneefall'); else if (e.snow >= 0.5) plus.push('leichter Schneefall');
  if (e.gust >= 50) minus.push(`Böen bis ${e.gust} km/h`); else if (e.gust <= 30) plus.push('wenig Wind');
  if (e.temp <= -12) minus.push(`${Math.round(e.temp)} °C`); else if (e.temp > 3) minus.push('Piste wird weich');
  if (e.low >= 85 && e.snow < 0.5) minus.push('eventuell Nebel');
  const t = minus.length >= 2 || minus.includes('Regen') ? 'Eher nicht' : minus.length ? 'Geht' : 'Gut';
  return { t, cls: t === 'Gut' ? 'g' : t === 'Geht' ? 'm' : 'b', plus, minus };
}

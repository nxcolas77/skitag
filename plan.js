// Tagesplan: Talstation, Losfahrzeit und Outfit. Reine Faustregeln, transparent erklärt.
import { addDays } from './api.js';

const at = (h, m) => h * 60 + m, clock = m => `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;
export const SETUP = 40; // Parken, Umziehen, Ticket ca. 40 Min. Liftstart je Gebiet in hours.js

function easter(y) { // Gaußsche Osterformel (Gregorianisch)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}
// Ungefähre Ferien in Bayern: Weihnachten, Fasching, Ostern
export function holiday(d) {
  const y = +d.slice(0, 4), md = d.slice(5), o = easter(y);
  if (md >= '12-23' || md <= '01-06') return 'Weihnachtsferien';
  const fa = addDays(o, -48); if (d >= fa && d <= addDays(fa, 4)) return 'Faschingsferien';
  if (d >= addDays(o, -6) && d <= addDays(o, 7)) return 'Osterferien';
  return '';
}
export function departure(drive, date, start = at(8, 30)) {
  const day = new Date(date + 'T12:00').getDay(), hol = holiday(date), busy = day === 0 || day === 6 || !!hol;
  const arrive = start - SETUP, low = arrive - Math.round(drive * 1.05 + 5), high = arrive - Math.round(drive * 1.3 + 15);
  return { arrive: clock(arrive), low: clock(low), high: clock(high), busy, why: hol || (day === 6 ? 'Samstag' : day === 0 ? 'Sonntag' : '') };
}

// Outfit aus gefühlter Temperatur am Berg, Wind, Sonne, Sicht und Schnee
// Kleidung nach Bedingungen, allgemein formuliert (keine Marken). F: gefühlte Temperatur am Berg
export function outfit(d, s, pref, danger) {
  const F = s.feels, wet = d.snowSki >= 1 || d.rainSki >= .5, windy = d.gust >= 45, sunny = d.sun >= 4 && d.low < 45;
  const top = ['Funktionsunterwäsche'];
  let warmth;
  if (F < -12) { top.push('Fleece', 'Daunenjacke', 'Hardshell'); warmth = 'Sehr kalt: alle Schichten.'; }
  else if (F < -5) { top.push('Daunen- oder Isojacke', 'Hardshell'); warmth = 'Kalt: warme Jacke unter die Hardshell.'; }
  else if (F < 2) { top.push(wet || windy ? 'Fleece' : 'Isolierte Skijacke'); if (wet || windy) top.push('Hardshell'); warmth = wet || windy ? 'Frisch und ' + (wet ? 'Schnee' : 'Wind') + ': Fleece unter die Hardshell.' : 'Frisch: eine warme Skijacke reicht.'; }
  else if (F < 7 || wet) { top.push('Hardshell oder dünne Skijacke'); warmth = 'Mild: nur eine dünne Schicht unter der Jacke, sonst schwitzt du.'; }
  else { top.push('Dünnes Fleece oder Softshell'); warmth = 'Warm: Softshell reicht, die Jacke kommt in den Rucksack.'; }
  const legs = [F < -5 ? 'Lange Funktionsunterhose' : 'Dünne Unterhose', F < -5 ? 'Gefütterte Skihose' : F < 7 || wet ? 'Skihose' : 'Dünne Shell-Skihose'];
  const extra = [F < -10 ? 'Fäustlinge' : F > 6 ? 'Dünne Handschuhe' : 'Skihandschuhe', 'Helm'];
  if (F < -5 || windy) extra.push('Buff oder Maske über die Nase'); else extra.push('Buff');
  if (F < -12) extra.push('Handwärmer');
  if (sunny) extra.push('Sonnencreme und Lippenschutz');
  const lens = sunny ? 'Sonnenscheibe (dunkel)' : 'Schlechtwetterscheibe (hell, mehr Kontrast)';
  let ski;
  if (pref === 'park') ski = 'Twin-Tip, weich';
  else if (d.fresh >= 20) ski = 'Breiter Freeride-Ski, ab ca. 100 mm';
  else if (d.temp > 3 && d.sun >= 3) ski = 'Allmountain-Ski, gegen Sulz am Nachmittag';
  else if (d.warm48 > 1 && d.fresh < 5) ski = 'Carving-Ski mit scharfen Kanten, eher eisig';
  else ski = 'Carving-Ski';
  const off = pref === 'powder';
  const pack = off ? `Lawinenrucksack mit LVS-Gerät, Schaufel und Sonde${danger ? ` · Lawinenstufe ${danger}` : ''}` : F >= 7 ? 'Kleiner Rucksack für die Jacke am Nachmittag' : 'Keiner nötig';
  return { top, legs, extra, lens, ski, pack, warmth, off, short: top[top.length - 1] };
}

// Ort der Talstation (von Hand gepflegt) und aufgeräumter Name; unsichere Orte bleiben leer
const PLACE = { 'Hochzillertal I': 'Kaltenbach', '8er Jet': 'Hochfügen', 'Penkenbahn': 'Mayrhofen', 'Horbergbahn': 'Schwendau', 'Ahornbahn': 'Mayrhofen',
  'Finkenberger Almbahn I': 'Finkenberg', 'Gletscherbus 1': 'Hintertux', 'Rosenalmbahn 1': 'Zell am Ziller', 'Isskogelbahn': 'Gerlos', 'Hahnenkammbahn': 'Kitzbühel',
  'Fleckalmbahn': 'Kirchberg', 'Hornbahn I': 'Kitzbühel', 'Salvenbahn I': 'Hopfgarten', '4EUB Brandstadl': 'Scheffau', 'Hexenwasserbahn': 'Söll',
  'SkiWeltbahn': 'Brixen im Thale', 'Steinbergbahn I': 'Leogang', 'Streuböden I': 'Fieberbrunn', 'Schattberg X-Press I': 'Saalbach', 'Giggijochbahn': 'Sölden',
  'Gaislachkoglbahn I': 'Sölden', 'Festkoglbahn': 'Obergurgl', 'Eisgratbahn 1': 'Mutterbergalm', 'KaiserBahn': 'Kühtai', 'Hoadlbahn': 'Axamer Lizum',
  'Muttereralmbahn': 'Mutters', 'Nassereinbahn': 'St. Anton', 'Galzigbahn': 'St. Anton', 'Albonabahn I': 'Stuben', 'Sonnenbahn Ladis-Fiss': 'Ladis',
  'Schönjochbahn I': 'Fiss', 'Komperdellbahn': 'Serfaus', 'Ehrwalder Almbahn': 'Ehrwald', 'Grubigsteinbahn': 'Lermoos', 'Seilbahn Zugspitze': 'Eibsee',
  'Tiroler Zugspitzbahn': 'Ehrwald', 'Gondelbahn Steinplatte': 'Waidring', 'Gondelbahn Seegatterl': 'Reit im Winkl', 'Stümpflingbahn': 'Spitzingsee', 'Suttenbahn': 'Rottach-Egern', 'Hausbergbahn': 'Garmisch', 'Kreuzeckbahn': 'Garmisch', 'Fellhornbahn I': 'Oberstdorf', 'Kanzelwandbahn': 'Riezlern',
  'Nebelhornbahn Sektion I': 'Oberstdorf', 'Planaibahn I': 'Schladming', 'Hauser Kaiblingbahn': 'Haus im Ennstal', 'Vierschach-Helm': 'Vierschach', 'Helmjet Sexten': 'Sexten' };
export const station = a => {
  const n = a.n.replace(/^\d+[A-Z]+ (.+)$/, '$1bahn').replace(/ (Sektion )?(I|1)$/, ''), o = PLACE[a.n];
  return { place: o || '', lift: n, text: o ? `${o}, Talstation ${n}` : `Talstation ${n}` };
};

export { snowCast } from './snow.js';

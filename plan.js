// Tagesplan: Talstation, Losfahrzeit und Outfit. Reine Faustregeln, transparent erklärt.
import { addDays } from './api.js';

const at = (h, m) => h * 60 + m, clock = m => `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;
export const LIFT_START = at(8, 30), SETUP = 40; // Liftstart meist 8:30, Parken, Umziehen, Ticket ca. 40 Min.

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
export function departure(drive, date) {
  const day = new Date(date + 'T12:00').getDay(), hol = holiday(date), busy = day === 0 || day === 6 || !!hol;
  const arrive = LIFT_START - SETUP, low = arrive - Math.round(drive * 1.05 + 5), high = arrive - Math.round(drive * 1.3 + 15);
  return { arrive: clock(arrive), low: clock(low), high: clock(high), busy, why: hol || (day === 6 ? 'Samstag' : day === 0 ? 'Sonntag' : '') };
}

// Outfit aus gefühlter Temperatur am Berg, Wind, Sonne, Sicht und Schnee
export function outfit(d, s, pref, danger) {
  const F = s.feels, wet = d.snowSki >= 1 || d.rainSki >= .5, windy = d.gust >= 45, sunny = d.sun >= 4 && d.low < 45;
  const top = ['Skiunterwäsche'];
  let warmth;
  if (F < -12) { top.push('Day One Quarter-Zip', 'Helium Daunenjacke', 'Arc\'teryx Beta'); warmth = 'Sehr kalt: alle Schichten.'; }
  else if (F < -5) { top.push('Helium Daunenjacke', 'Arc\'teryx Beta'); warmth = 'Kalt: Daune unter die Beta.'; }
  else if (F < 2) { top.push('Helium Daunenjacke'); if (wet || windy) top.push('Arc\'teryx Beta'); warmth = wet || windy ? 'Frisch und ' + (wet ? 'Schnee' : 'Wind') + ': Beta über die Daune.' : 'Frisch: Daune reicht, die Beta bleibt im Auto.'; }
  else if (F < 7 || wet) { top.push('Arc\'teryx Beta'); warmth = 'Mild: Beta direkt über die Unterwäsche, dann schwitzt du nicht.'; }
  else { top.push('Day One Quarter-Zip'); warmth = 'Warm: Quarter-Zip reicht, Beta in den Rucksack.'; }
  const extra = ['Hestra Handschuhe', 'Giro Helm'];
  if (F < -5 || windy) extra.push('Buff über die Nase'); else extra.push('Buff');
  if (F < -12) extra.push('Handwärmer für die Fingerhandschuhe');
  const lens = sunny ? 'Sonnenscheibe (dunkel)' : 'Schlechtwetterscheibe (hell, mehr Kontrast)';
  let ski;
  if (pref === 'park') ski = 'Twin-Tip, weich';
  else if (d.fresh >= 20) ski = 'Breiter Freeride-Ski, ab ca. 100 mm';
  else if (d.temp > 3 && d.sun >= 3) ski = 'Allmountain-Ski, gegen Sulz am Nachmittag';
  else if (d.warm48 > 1 && d.fresh < 5) ski = 'Carving-Ski mit scharfen Kanten, eher eisig';
  else ski = 'Carving-Ski';
  const off = pref === 'powder';
  const pack = off ? `Ortovox Avabag mit LVS, Schaufel und Sonde${danger ? ` · Lawinenstufe ${danger}` : ''}` : !top.includes('Arc\'teryx Beta') && F >= 7 ? 'Ortovox Free Rider 28, Beta für den Nachmittag rein' : 'Keiner nötig';
  return { top, legs: ['Skiunterwäsche', 'Harlaut Hose'], extra, lens, ski, pack, warmth, off };
}

// Ort der Talstation (von Hand gepflegt) und aufgeräumter Name; unsichere Orte bleiben leer
const PLACE = { 'Hochzillertal I': 'Kaltenbach', '8er Jet': 'Hochfügen', 'Penkenbahn': 'Mayrhofen', 'Horbergbahn': 'Schwendau', 'Ahornbahn': 'Mayrhofen',
  'Finkenberger Almbahn I': 'Finkenberg', 'Gletscherbus 1': 'Hintertux', 'Rosenalmbahn 1': 'Zell am Ziller', 'Isskogelbahn': 'Gerlos', 'Hahnenkammbahn': 'Kitzbühel',
  'Fleckalmbahn': 'Kirchberg', 'Hornbahn I': 'Kitzbühel', 'Salvenbahn I': 'Hopfgarten', '4EUB Brandstadl': 'Scheffau', 'Hexenwasserbahn': 'Söll',
  'SkiWeltbahn': 'Brixen im Thale', 'Steinbergbahn I': 'Leogang', 'Streuböden I': 'Fieberbrunn', 'Schattberg X-Press I': 'Saalbach', 'Giggijochbahn': 'Sölden',
  'Gaislachkoglbahn I': 'Sölden', 'Festkoglbahn': 'Obergurgl', 'Eisgratbahn 1': 'Mutterbergalm', 'KaiserBahn': 'Kühtai', 'Hoadlbahn': 'Axamer Lizum',
  'Muttereralmbahn': 'Mutters', 'Nassereinbahn': 'St. Anton', 'Galzigbahn': 'St. Anton', 'Albonabahn I': 'Stuben', 'Sonnenbahn Ladis-Fiss': 'Ladis',
  'Schönjochbahn I': 'Fiss', 'Komperdellbahn': 'Serfaus', 'Ehrwalder Almbahn': 'Ehrwald', 'Grubigsteinbahn': 'Lermoos', 'Seilbahn Zugspitze': 'Eibsee',
  'Tiroler Zugspitzbahn': 'Ehrwald', 'Hausbergbahn': 'Garmisch', 'Kreuzeckbahn': 'Garmisch', 'Fellhornbahn I': 'Oberstdorf', 'Kanzelwandbahn': 'Riezlern',
  'Nebelhornbahn Sektion I': 'Oberstdorf', 'Planaibahn I': 'Schladming', 'Hauser Kaiblingbahn': 'Haus im Ennstal', 'Vierschach-Helm': 'Vierschach', 'Helmjet Sexten': 'Sexten' };
export const station = a => {
  const n = a.n.replace(/^\d+[A-Z]+ (.+)$/, '$1bahn').replace(/ (Sektion )?(I|1)$/, ''), o = PLACE[a.n];
  return { place: o || '', lift: n, text: o ? `${o}, Talstation ${n}` : `Talstation ${n}` };
};

// Schneeprognose: wie fährt sich der Schnee? Faustregeln aus Temperatur, Sonne, Wind und Neuschnee
export function snowCast(d, pref) {
  // refrozen: warm oder Regen, dann wieder gefroren; viel Neuschnee deckt den Harsch zu
  const fresh = d.fresh, refrozen = (d.warm48 > 1.5 || d.rain72 >= 1) && d.morning <= -1 && !(fresh >= 15 && d.rain72 < 1), warmDay = d.temp > 1.5, sunny = d.sun >= 3;
  const windy = (d.snowGust ?? d.gust) >= 50, T = d.snowT ?? d.temp;
  let powder;
  if (fresh < 8) powder = { t: 'Kaum Neuschnee', x: 'Abseits eher Altschnee, oft verspurt oder mit Deckel.' };
  else if (d.rain72 >= 1 || d.warm48 > 2) powder = { t: 'Schwerer, nasser Neuschnee', x: 'Seit dem Schneefall war es warm oder hat geregnet. Unten oft Bruchharsch.' };
  else if (windy) powder = { t: 'Windgepresst', x: 'Viel Wind beim Schneefall: Triebschnee, mal Pulver, mal harte Platten. Achtung Lawinengefahr.' };
  else if (T <= -8) powder = { t: 'Champagne Powder', x: 'Sehr kalt geschneit: leicht und trocken, staubt richtig.' };
  else if (T <= -4) powder = { t: 'Leichter Pulver', x: 'Kalt geschneit, schön fluffig.' };
  else if (T <= -1) powder = { t: 'Mittelschwerer Pulver', x: 'Um minus 2 Grad geschneit: trägt gut, aber nicht staubig.' };
  else powder = { t: 'Schwerer Neuschnee', x: 'Bei Temperaturen um null geschneit: kompakt und anstrengend.' };
  if (fresh >= 8 && warmDay && sunny && !powder.t.startsWith('Schwer')) powder.x += ' In der Sonne wird er mittags schnell schwer, Nordhänge bleiben länger gut.';
  let piste;
  if (d.snowSki >= 5) piste = { t: 'Weich mit Neuschnee', x: 'Es schneit tagsüber: griffig, aber ab Mittag Haufen auf der Piste.' };
  else if (fresh >= 10 && !refrozen) piste = { t: 'Griffig, frisch präpariert', x: 'Neuschnee eingearbeitet: perfekte Unterlage zum Carven.' };
  else if (refrozen && warmDay && sunny) piste = { t: 'Morgens hart, mittags Sulz', x: 'Über Nacht gefroren: früh eisig, ab etwa 11 Uhr weich. Früh die Nordhänge meiden, mittags Sonnenseite.' };
  else if (refrozen) piste = { t: 'Hart bis eisig', x: 'Es war warm und ist wieder gefroren. Scharfe Kanten, Schattenhänge meiden.' };
  else if (d.temp > 4) piste = { t: 'Sulzig und weich', x: 'Sehr warm: früh am besten, nachmittags schwer und buckelig.' };
  else if (warmDay && sunny) piste = { t: 'Griffig, mittags weich', x: 'Morgens gute Kanten, nachmittags wird es auf der Sonnenseite weich.' };
  else if (d.temp <= -10) piste = { t: 'Kalt und stumpf', x: 'Sehr kalter Schnee: griffig, aber langsam und etwas ruppig.' };
  else piste = { t: 'Griffig', x: 'Kalter, trockener Pistenschnee: gute Kanten den ganzen Tag.' };
  if (pref === 'powder') return { main: powder, side: piste };
  if (pref === 'park') return { main: { t: piste.t, x: piste.x + (piste.t.startsWith('Hart') ? ' Kicker-Landungen hart, eher Rails.' : '') }, side: powder };
  return { main: piste, side: powder };
}

// Nachtskifahren unter Flutlicht, laut Skigebiet (Stand 2026-12-24). Je Gebiet eine oder mehrere Zeiten:
// days: Wochentage (0 = Sonntag), start/end: erster und letzter Tag (MM-TT), price: Abendkarte [Erw, Jugend, Kind] oder null,
// pass: true, wenn der normale Skipass am Abend gilt; maybe: bis zu diesem Tag ist der Start nur voraussichtlich, das Skigebiet nennt keinen genauen Tag; aim: Ankunft fürs reine Abendskifahren, wenn das Licht schon nachmittags angeht
const SPITZ = 'https://www.alpenbahnen-spitzingsee.de/de/nachtskilauf.html', HW = 'https://www.planai.at/de/aktivitaeten/skifahren/nachtskilauf-hochwurzen';
const HWX = { from: '19:00', to: '21:30', where: 'Hochwurzen', run: 'Piste 33, rund 3 km von der Bergstation ins Tal', price: [36, 27.5, 18],
  note: 'Eigene Abendkarte, die Tageskarte gilt nicht. Die Piste bleibt bis 23 Uhr beleuchtet.', url: HW };
export const NIGHT = {
  'd98cdd6d5e': [{ days: [4, 5], from: '18:30', to: '21:30', start: '01-07', end: '03-05', maybe: '01-31', run: 'Stümpfling-Abfahrt', price: [26, 23, 17],
    note: 'Wer am selben Tag schon einen Skipass hat, zahlt weniger. Nicht im Alpen Plus Saisonskipass enthalten. Endet spätestens Anfang März. Das Skigebiet nennt als Start nur „voraussichtlich im Januar“.', url: SPITZ }],
  '37ee9c6ba5': [{ days: [3, 4, 5, 6], from: '18:30', to: '21:30', start: '12-25', end: '03-13', where: 'Söll', run: '10 km beleuchteten Pisten in Söll (Keat, Hexen6er, Hans im Glück, Stöckl, Talabfahrt)',
    price: [40, 30, 20], note: 'Eigene Nachtskikarte, die Tageskarte gilt am Abend nicht. Zugang über die Gondelbahn Hexenwasser.', url: 'https://www.skiwelt.at/de/nachtskifahren-in-soell.html' }],
  '180faeea32': [{ days: [1, 3, 5], from: '16:30', to: '21:30', start: '12-15', end: '03-31', where: 'Hinterglemm', run: 'blauen Abfahrt an der Unterschwarzachbahn (A9) mit Funslope',
    price: [37, 27.5, 18.5], pass: true, aim: '18:00', note: 'Mit gültigem Tagesskipass inklusive, sonst Abendkarte ab 17 Uhr. Genaue Start- und Endtage nennt das Skigebiet nicht.', url: 'https://www.saalbach.com/de/service/infrastruktur/flutlicht-piste-a9-u-bahn_a_1690' }],
  'e587928ea7': [
    { days: [2], from: '17:45', to: '22:00', start: '12-12', end: '03-30', where: 'Fiss', run: 'Möseralmabfahrt in Fiss, um 20:30 Uhr Nightflow-Show', price: null,
      note: 'Preis für den Abend nennt das Skigebiet nicht.', url: 'https://www.serfaus-fiss-ladis.at/de/events-und-erlebnisse/erlebnisprogramm/nachtskilauf-in-fiss_event_15758201' },
    { days: [3], from: '18:00', to: '23:00', start: '12-05', end: '03-31', where: 'Serfaus', run: 'Mittelabfahrt in Serfaus, letzte Bergfahrt 22:30 Uhr', price: null,
      note: 'Teil der Adventure Night am Komperdell. Preis für den Abend nennt das Skigebiet nicht.', url: 'https://www.serfaus-fiss-ladis.at/de/events-und-erlebnisse/erlebnisprogramm/nachtskilauf-in-serfaus_event_15794293' }],
  '1fd29b0215': [{ ...HWX, days: [1, 2, 3, 4, 5, 6], start: '12-25', end: '01-09' }, { ...HWX, days: [2, 3, 4, 5, 6], start: '01-12', end: '03-13' }, { ...HWX, days: [3, 4, 5, 6], start: '03-17', end: '03-27' }],
};

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const dayText = days => days.length > 2 && days.every((d, i) => !i || d === days[i - 1] + 1) ? `${WD[days[0]]} bis ${WD[days.at(-1)]}` : days.map(x => WD[x]).join(', ').replace(/, ([^,]+)$/, ' und $1');
// Saison über den Jahreswechsel: start im Dezember, end im Frühjahr
const inSeason = (md, s, e) => s <= e ? md >= s && md <= e : md >= s || md <= e;

// Welche Flutlicht-Zeit gilt an diesem Tag? null, wenn keine
export function nightOn(id, date) {
  const md = date.slice(5), wd = new Date(date + 'T12:00').getDay();
  return (NIGHT[id] || []).find(n => n.days.includes(wd) && inSeason(md, n.start, n.end)) || null;
}

export const unsure = (n, date) => !!n.maybe && date.slice(5) <= n.maybe;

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

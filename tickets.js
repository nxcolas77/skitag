// Ticketpreise Winter 2026/27, von Hand von den offiziellen Seiten übernommen (Stand siehe CHECKED).
// p: Tageskarte an der Kasse in der Hauptsaison [Erwachsene, Jugend, Kind] in Euro.
// ab: Preis schwankt (dynamische Preise), angegeben ist der niedrigste.
// pass: Saisonkarten, mit denen das Gebiet ohne Tageskarte geht.
export const SEASON = '2026/27', CHECKED = '2026-12-21';

export const PASSES = {
  snow: { name: 'Snow Card Tirol', price: [1227, 982, 613], url: 'https://www.snowcard.tirol.at/',
    info: 'Saisonkarte für über 90 Tiroler Skigebiete. Im Vorverkauf bis Ende Oktober günstiger (1.080 €).' },
  frei: { name: 'Freizeitticket Tirol', price: [908, 726, 472], url: 'https://www.freizeitticket.at/winter/ski-snowboard/',
    info: 'Jahreskarte rund um Innsbruck, dazu Bäder und Rodelbahnen. U23 zahlt 817 €.' },
  ziller: { name: 'Zillertaler Superskipass', url: 'https://www.zillertalarena.com/krimml/winter/skipass-tarife/',
    info: 'Gilt ab 2 Tagen im ganzen Zillertal. 2 Tage kosten 163,50 €.' },
};

const ZT = 'Zillertal: einheitliche Preise in allen Gebieten';
export const TICKETS = {
  '99cef648d8': { p: [83, 65.5, 37], pass: ['snow', 'ziller'], note: 'Mit Gästekarte 1 € günstiger', url: 'https://www.hochzillertal.com/preise/skipass-preise' },
  '0e7ba1fd10': { p: [82, 65.5, 37], pass: ['snow', 'ziller'], note: ZT, url: 'https://www.mayrhofen.at/de/mountopolis/winter/skipass-preise-oeffnungszeiten' },
  'fd2502303c': { p: [82, 65.5, 37], pass: ['snow', 'ziller'], note: ZT, url: 'https://www.hintertuxergletscher.at/' },
  'bbbfaa2781': { p: [82, 65.5, 37], pass: ['snow', 'ziller'], url: 'https://www.zillertalarena.com/krimml/winter/skipass-tarife/' },
  '1eeb56a801': { p: [83, 62.5, 41.5], pass: ['snow'], note: 'Premium-Saison, sonst ab 69 €', url: 'https://www.kitzski.at/de/tickets-gutscheine/skiticket.html' },
  '37ee9c6ba5': { p: [79.5, 59.5, 40], pass: ['snow'], note: 'Premium-Saison, sonst 71,50 €', url: 'https://www.skiwelt.at/de/tarif-uebersicht.html' },
  '180faeea32': { p: [82, 61.5, 41], pass: [], url: 'https://www.saalbach.com/de/winter/skitickets/hauptsaison' },
  '78e5f98d85': { p: [84.5, 67.5, 46.5], pass: ['snow'], url: 'https://www.soelden.com/de/aktivitaeten/winter/skifahren-snowboarden/skipaesse-preise/winter' },
  'f94a892361': { p: [69.5, 56, 38.5], ab: true, pass: ['snow', 'frei'], note: 'Preis je nach Tag, online günstiger', url: 'https://www.gurgl.com/de/aktivitaeten/winter/skifahren-snowboarden/skipaesse-preise/skipasspreise' },
  '99f28adeac': { p: [75.5, 49.1, 37.8], pass: ['snow', 'frei'], url: 'https://www.stubaier-gletscher.com/skigebiet/preise/' },
  'a12bb085d8': { p: [66.5, 53, 36.5], pass: ['snow', 'frei'], note: 'Top-Saison, sonst ab 50,50 €', url: 'https://www.kuehtai.info/winter/skipass-preise/' },
  '4d065e674f': { p: [67, 53.5, 40], pass: ['snow', 'frei'], note: 'Preis für die Axamer Lizum, die Muttereralm hat eine eigene Tageskarte', url: 'https://www.axamer-lizum.at/winter/preise' },
  '0eb3f50550': { p: [85, 78, 51], pass: ['frei'], note: 'Freizeitticket nur für 3 Tage im Winter', url: 'https://www.skiarlberg.at/de/tickets-saisonzeiten/preise-tickets-winter' },
  'e587928ea7': { p: [80.5, 69, 52], pass: ['snow'], url: 'https://www.serfaus-fiss-ladis.at/de/winterurlaub/skipasspreise-saisonzeiten/ohne-sfl-gaestekarte' },
  '3b83b24cb8': { p: [70.5, 56.5, 35.5], pass: ['snow'], note: 'Gilt auch in Lermoos und Biberwier', url: 'https://www.almbahn.at/de/preise-zeiten/preise-im-winter/skipaesse/' },
  'd5a7de3062': { p: [70.5, 56.5, 35.5], pass: ['snow'], note: 'Gilt auch in Ehrwald und Biberwier', url: 'https://www.bergbahnen-langes.at/tarife/winter/' },
  '9e8a091097': { p: [78, 62.5, 39], pass: [], note: 'Online 70,50 €', url: 'https://zugspitze.de/Downloads/Tarife/W2627_Preistafel%20Gesamt%C3%BCbersicht%20alle%20Gebiete_A4.pdf' },
  'fa473fa12a': { p: [72, 57.5, 36], pass: [], note: 'Online 69 €', url: 'https://zugspitze.de/Downloads/Tarife/W2627_Preistafel%20Gesamt%C3%BCbersicht%20alle%20Gebiete_A4.pdf' },
  '8a5063e324': { p: [72.9, 56.1, 31.3], pass: [], note: 'Gilt in allen Oberstdorfer Gebieten', url: 'https://www.ok-bergbahnen.com/preise/' },
  'a4ab6152ad': { p: [72.9, 56.1, 31.3], pass: [], note: 'Gilt in allen Oberstdorfer Gebieten', url: 'https://www.ok-bergbahnen.com/preise/' },
  '1fd29b0215': { p: [81.5, 61, 41], pass: [], note: 'Online ab 69,50 €', url: 'https://www.schladming-dachstein.at/de/urlaub-planen/tickets-preise/ski-tickets' },
  '337c8cd2d6': { p: [66, 49.5, 33], pass: ['snow'], note: 'Super-Dienstag 43 € für alle: 12., 19., 26. Januar und 9., 16., 23. März', url: 'https://www.steinplatte.tirol/de/preise-winter.html' },
  'd98cdd6d5e': { p: [53, 46, 25], pass: [], note: 'Ab 14 Uhr 24 €, Nachtskilauf 26 €', url: 'https://www.alpenbahnen-spitzingsee.de/media/a18538-alpenplus-folder-pistenplan-spitzingsee2026-27-web-2.pdf' },
  '3768b8c925': { p: [83, 58, 58], pass: [], note: 'Junior gilt bis 17, Kinder bis 7 mit Erwachsenem gratis', url: 'https://www.dreizinnen.com/de/skifahren/tickets-preise/tickets-preise' },
};

export const euro = x => x.toLocaleString('de-DE', { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
// Kurzfassung für den Tagesplan: was kostet der Tag für Erwachsene, oder ist er mit der eigenen Karte drin
export function ticketShort(id, own) {
  const t = TICKETS[id]; if (!t) return null;
  if (own && t.pass.includes(own)) return { main: 'Inklusive', sub: `mit deiner ${PASSES[own].name}${own === 'frei' && id === '0eb3f50550' ? ' (3 Tage)' : ''}` };
  return { main: (t.ab ? 'ab ' : '') + euro(t.p[0]), sub: 'Tageskarte für Erwachsene' };
}

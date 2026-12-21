// Schneeprognose: reine Funktionen ohne Abhängigkeiten, genutzt von Bewertung (score.js) und Anzeige
export function snowCast(d, pref) {
  if (d.morning === undefined) return { main: { t: 'Unbekannt', q: 70, x: '' }, side: { t: 'Unbekannt', q: 70, x: '' } }; // alte Wetterdaten im Speicher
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
  if (d.snowSki >= 5) piste = { t: 'Weich mit Neuschnee', q: 72, x: 'Es schneit tagsüber: griffig, aber ab Mittag Haufen auf der Piste.' };
  else if (fresh >= 10 && !refrozen) piste = { t: 'Griffig, frisch präpariert', q: 100, x: 'Neuschnee eingearbeitet: perfekte Unterlage zum Carven.' };
  else if (refrozen && warmDay && sunny) piste = { t: 'Morgens hart, mittags Sulz', q: 50, x: 'Über Nacht gefroren: früh eisig, ab etwa 11 Uhr weich. Früh die Nordhänge meiden, mittags Sonnenseite.' };
  else if (refrozen) piste = { t: 'Hart bis eisig', q: 15, x: 'Es war warm und ist wieder gefroren. Scharfe Kanten, Schattenhänge meiden.' };
  else if (d.temp > 4) piste = { t: 'Sulzig und weich', q: 40, x: 'Sehr warm: früh am besten, nachmittags schwer und buckelig.' };
  else if (warmDay && sunny) piste = { t: 'Griffig, mittags weich', q: 82, x: 'Morgens gute Kanten, nachmittags wird es auf der Sonnenseite weich.' };
  else if (d.temp <= -10) piste = { t: 'Kalt und stumpf', q: 70, x: 'Sehr kalter Schnee: griffig, aber langsam und etwas ruppig.' };
  else piste = { t: 'Griffig', q: 90, x: 'Kalter, trockener Pistenschnee: gute Kanten den ganzen Tag.' };
  if (pref === 'powder') return { main: powder, side: piste };
  if (pref === 'park') return { main: { t: piste.t, q: piste.q, x: piste.x + (piste.t.startsWith('Hart') ? ' Kicker-Landungen hart, eher Rails.' : '') }, side: powder };
  return { main: piste, side: powder };
}

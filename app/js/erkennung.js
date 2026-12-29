// Vorschläge aus freiem Text. Wenige, sichere Regeln statt Rätselraten. Hier wird nur vorgeschlagen, nie geändert.
import { TAGE, MONATE, iso, plus, plusMonate, montag, ausIso, gueltig, kurz } from './datum.js';
import { erwaehnungen } from './text.js';

const A = '(?<![\\p{L}\\d])', Z = '(?![\\p{L}\\d])';
const R = (s, f = 'iu') => new RegExp(A + '(?:' + s + ')' + Z, f);
const ZAHL = { ein: 1, einem: 1, einer: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, vierzehn: 14 };
const zahl = s => ZAHL[s.toLowerCase()] ?? parseInt(s, 10);
const TAG = TAGE.join('|') + '|Sonnabend', MON = MONATE.join('|'), N = `\\d{1,3}|${Object.keys(ZAHL).join('|')}`;
const VOR = '(?:(?:bis spätestens|spätestens|bis zum|bis|am|ab|zum|vor) )?';
const wtag = s => /sonnabend/i.test(s) ? 6 : TAGE.findIndex(t => t.toLowerCase() === s.toLowerCase());
const mtag = s => MONATE.findIndex(m => m.toLowerCase() === s.toLowerCase());
const naechsterTag = (heute, w) => plus(heute, ((w - ausIso(heute).getDay() + 7) % 7) || 7);
function ohneJahr(t, m, heute) {
  const j = ausIso(heute).getFullYear(), f = x => `${x}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
  for (let i = 0; i < 9; i++) if (gueltig(f(j + i)) && f(j + i) >= heute) return f(j + i);
  return null;
}
const REGELN = [
  [R(`jede[nrs]? (tag|woche|monat|jahr|${TAG})`), (m, h) => {
    const w = m[1].toLowerCase(), t = wtag(w);
    if (t >= 0) return { faellig: naechsterTag(h, t), wdh: { einheit: 'woche', n: 1 } };
    return { faellig: h, wdh: { einheit: w, n: 1 } };
  }],
  [R('täglich|wöchentlich|monatlich|jährlich'), (m, h) => ({ faellig: h, wdh: { einheit: { t: 'tag', w: 'woche', m: 'monat', j: 'jahr' }[m[0][0].toLowerCase()], n: 1 } })],
  [R(`alle (${N}) (tag|woche|monat|jahr)(?:en|e|n)?`), (m, h) => ({ faellig: h, wdh: { einheit: m[2].toLowerCase(), n: zahl(m[1]) } })],
  [R(VOR + 'übermorgen'), (m, h) => ({ faellig: plus(h, 2) })],
  [R(VOR + 'heute(?: (?:abend|nachmittag|mittag|noch))?'), (m, h) => ({ faellig: h })],
  [new RegExp(`(?<!(?:guten|am|der|den|jeden|dieser|diesen) )${A}${VOR}(?:morgen|^Morgen)(?: (?:früh|vormittag|mittag|nachmittag|abend))?${Z}`, 'u'), (m, h) => ({ faellig: plus(h, 1) })],
  [R(`${VOR}(${TAG}) in (?:einer|1) woche`), (m, h) => ({ faellig: plus(naechsterTag(h, wtag(m[1])), 7) })],
  [new RegExp(`(?<!(?:letzten|vergangenen|vorigen|letzter) )${A}${VOR}(?:(?:nächsten|kommenden|diesen) )?(${TAG})${Z}`, 'iu'), (m, h) => ({ faellig: naechsterTag(h, wtag(m[1])) })],
  [R(`(?:in|innerhalb von) (${N}) (tag|woche|monat)(?:en|e|n)?`), (m, h) => {
    const n = zahl(m[1]); return { faellig: /tag/i.test(m[2]) ? plus(h, n) : /woche/i.test(m[2]) ? plus(h, 7 * n) : plusMonate(h, n) };
  }],
  [R('(?:bis )?(?:zum )?ende (?:der|dieser) woche|(?:bis )?wochenende|am wochenende'), (m, h) => {
    const ziel = /wochenende/i.test(m[0]) ? 5 : 4, d = plus(montag(h), ziel); return { faellig: d < h ? plus(d, 7) : d };
  }],
  [R('(?:bis )?(?:zum )?(?:ende (?:des|dieses) monats|monatsende)'), (m, h) => ({ faellig: plus(plusMonate(h.slice(0, 8) + '01', 1), -1) })],
  [R('nächste woche'), (m, h) => ({ faellig: plus(montag(h), 7) })],
  [R('nächsten monat'), (m, h) => ({ faellig: plusMonate(h.slice(0, 8) + '01', 1) })],
  [R(`${VOR}(\\d{1,2})\\. ?(${MON})(?: (\\d{4}))?`), (m, h) => datum(m[1], mtag(m[2]) + 1, m[3], h)],
  [R(`${VOR}(\\d{4}-\\d{2}-\\d{2})`), m => gueltig(m[1]) ? { faellig: m[1] } : null],
  [new RegExp(`${A}${VOR}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})?(?!\\d)`, 'iu'), (m, h) => datum(m[1], m[2], m[3], h)],
];
function datum(t, m, j, h) {
  if (+m < 1 || +m > 12) return null;
  if (!j) { const f = ohneJahr(+t, +m, h); return f && { faellig: f }; }
  const f = `${j.length === 2 ? '20' + j : j}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
  return gueltig(f) ? { faellig: f } : null;
}
export function findeDatum(text, heute = iso()) {
  let fund = null;
  for (const [re, f] of REGELN) {
    const m = re.exec(text); if (!m) continue;
    const d = f(m, heute); if (!d) continue;
    fund = { ...d, von: m.index, bis: m.index + m[0].length }; break;
  }
  const u = /(?<![\d.:])(?:(?:um|gegen|ab) )?(?:([01]?\d|2[0-3]):([0-5]\d)(?: ?Uhr)?|([01]?\d|2[0-3]) ?Uhr(?: ([0-5]\d))?)(?![\d\p{L}])/iu.exec(text);
  if (u) {
    const zeit = `${(u[1] ?? u[3]).padStart(2, '0')}:${u[2] ?? u[4] ?? '00'}`;
    fund = fund ? { ...fund, zeit, uVon: u.index, uBis: u.index + u[0].length } : { faellig: heute, zeit, nurZeit: true, von: u.index, bis: u.index + u[0].length };
  }
  return fund;
}
export function ohneDatum(t, d) {
  if (!d) return t;
  const teile = [[d.von, d.bis]]; if (d.uVon != null) teile.push([d.uVon, d.uBis]);
  for (const [a, b] of teile.sort((x, y) => y[0] - x[0])) t = t.slice(0, a) + ' ' + t.slice(b);
  return t.replace(/\s+/g, ' ').replace(/ ([,.;!?])/g, '$1').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');
}
const VERBEN = new Set(`abholen anrufen antworten arbeiten ausfüllen beantragen beantworten bearbeiten begleichen besorgen besprechen bestellen bestätigen bezahlen bringen buchen drucken einreichen einrichten einkaufen eintragen erledigen erinnern erstellen fertigmachen fertigstellen finden fragen geben gießen holen informieren installieren kaufen klären kontrollieren korrigieren kündigen laden lesen liefern löschen machen melden mitbringen mitnehmen nachfragen notieren organisieren packen planen posten prüfen putzen räumen recherchieren renovieren reparieren reservieren sammeln schauen schicken schneiden schreiben senden sortieren sprechen starten stornieren suchen tanken tauschen teilen telefonieren testen treffen überarbeiten übergeben überweisen umbuchen unterschreiben verabreden verbessern vereinbaren verlängern verschicken versenden vorbereiten vorlegen warten waschen wechseln weiterleiten zahlen zeichnen zurückgeben zurückrufen zusagen absagen`.split(' '));
const PRAEFIX = /^(an|auf|ab|aus|ein|vor|zu|mit|nach|zurück|weiter|hin|um|durch|fertig|los|weg|frei)(zu)?/;
const istVerb = w => { w = w.toLowerCase(); return VERBEN.has(w) || VERBEN.has(w.replace(PRAEFIX, '')) && w.replace(PRAEFIX, '').length > 3; };
const AUFTAKT = /^(to-?do|aufgabe|erledigen)\s*:?\s+|^(noch|bitte|nicht vergessen|dran denken|denk(?:e|en)? an|erinnere? mich(?: an| daran)?)[,:]?\s+/iu;
const PFLICHT = /(?<!\p{L})(ich|wir) (muss|müssen|sollte|sollten|soll|sollen)(?!\p{L})|(?<!\p{L})(muss|müssen) (ich |wir )?noch(?!\p{L})/iu;
const VERGANGEN = /(?<!\p{L})(hat|habe|haben|hatte|hatten|wurde|wurden|war|waren|wollte|gestern|konnte|konnten)(?!\p{L})/iu;

function alsAufgabe(teil, heute) {
  const d = findeDatum(teil, heute);
  let titel = ohneDatum(teil, d).replace(/[.!]+$/, '').trim();
  if (!titel || VERGANGEN.test(titel)) return null;
  const auftakt = AUFTAKT.test(titel), letztes = titel.split(/\s+/).at(-1).replace(/[^\p{L}-]/gu, '');
  const verb = titel.includes(' ') && istVerb(letztes);
  const pflicht = PFLICHT.test(titel);
  // Ein künftiger Termin ohne Tunwort („Zahnarzt Freitag 14 Uhr“) zählt, wenn er knapp ist.
  const termin = d && (d.zeit || d.faellig > heute) && titel.split(/\s+/).length <= 5 && !/(?<!\p{L})(ist|sind|bin|geht|kommt|wird)(?!\p{L})/iu.test(titel);
  if (!auftakt && !verb && !pflicht && !termin) return null;
  titel = titel.replace(AUFTAKT, '');
  if (!titel) return null;
  return { titel: titel[0].toUpperCase() + titel.slice(1), faellig: d?.faellig, zeit: d?.zeit, wdh: d?.wdh };
}
const KEINNAME = new Set('Kunden Kunde Kollegen Kollege Kollegin Freunden Freund Freundin Familie Team Chef Chefin Leuten Mama Papa Mutter Vater Kindern Kind Bank Arzt Zahnarzt Büro Hotel Schule Versicherung Steuerberater Handwerker Vermieter Nachbarn Nachbar Firma Projekt Konzept Agentur Werkstatt Support Post Hund Projektleiter Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag'.split(' '));
const NAME = '((?:(?:Herrn?|Frau|Dr\\.) )?\\p{Lu}\\p{Ll}+(?:-\\p{Lu}\\p{Ll}+)?(?: \\p{Lu}\\p{Ll}+(?:-\\p{Lu}\\p{Ll}+)?)?)';
const REDEN = '(?:gesprochen|telefoniert|telefonieren|getroffen|treffen|sprechen|gechattet|essen|verabredet|besprochen|besprechen)';
export function findePerson(text) {
  const m = new RegExp(`${A}[Mm]it ${NAME}(?= [^.;!?]*?${REDEN}${Z})`, 'u').exec(text)
    || new RegExp(`(?:^|[,.;] ?)${NAME} (?:zurückrufen|anrufen|fragen|treffen)${Z}`, 'u').exec(text);
  if (!m) return null;
  let name = m[1].replace(/^Herrn /, 'Herr ');
  const w = name.split(' ');
  if (KEINNAME.has(w[0])) return null;
  if (w.length > 1 && KEINNAME.has(w.at(-1))) name = w.slice(0, -1).join(' ');
  return name;
}
/**
 * Ergebnis: { aufgabe, projektNeu, personNeu, bekannt: [Eintrag] } oder null.
 * aufgabe.ganz = der ganze Text ist die Aufgabe; sonst nur aufgabe.teil.
 */
export function erkenne(text, ziele = [], heute = iso()) {
  text = (text || '').trim();
  if (text.length < 3) return null;
  const erg = { aufgabe: null, projektNeu: null, personNeu: null, bekannt: [] };
  const p = /^(?:neues )?projekt:?\s+(\p{L}[^.\n]{1,80})$/iu.exec(text);
  if (p && !istVerb(p[1].split(' ').at(-1))) erg.projektNeu = p[1].trim();
  else {
    const erste = text.split('\n')[0];
    // Datumspunkte („12.3.“) dürfen keinen Satz beenden, deshalb nur nach Buchstaben trennen.
    const teile = erste.split(/(?<=\p{L}{2})[.;!](?:\s+|$)|,\s+(?:dann |und dann |danach )?|\s+und dann\s+/u).filter(x => x?.trim());
    const ganz = teile.length < 3 && !/[.;!]\s/.test(erste) ? alsAufgabe(erste, heute) : null;
    if (ganz && (teile.length === 1 || AUFTAKT.test(erste))) erg.aufgabe = { ...ganz, ganz: true };
    else for (const t of teile.reverse()) {
      const a = alsAufgabe(t.trim(), heute);
      if (a) { erg.aufgabe = { ...a, ganz: teile.length === 1, teil: t.trim() }; break; }
    }
  }
  for (const z of ziele) if (erwaehnungen(text, [z.titel, ...(z.alias || [])]).length) erg.bekannt.push(z);
  const person = findePerson(text);
  if (person && !erg.bekannt.some(b => [b.titel, ...(b.alias || [])].some(n => n.includes(person) || person.includes(n)))
    && !text.includes(`[[${person}`)) erg.personNeu = person;
  return erg.aufgabe || erg.projektNeu || erg.personNeu || erg.bekannt.length ? erg : null;
}
export const aufgabeText = (a, heute) => `Aufgabe${a.faellig ? ` für ${kurz(a.faellig, heute)}` : ''}${a.zeit ? `, ${a.zeit} Uhr` : ''}`;

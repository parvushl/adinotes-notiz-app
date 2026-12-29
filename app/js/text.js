// Reine Textwerkzeuge: Verlinkungen, Schlagworte, Vergleichsform.
export const LINK = /\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]*))?\]\]/g;
export const BLOCKLINK = /\(\(([a-z0-9-]{6,40})\)\)/g;
export const TAG = /(?<![\p{L}\d&/#])#([\p{L}][\p{L}\d_/-]*)/gu;

/** Vergleichsform: Groß/klein, Umlaute und deren Umschreibung (ä = ae = a) fallen zusammen. */
export const falte = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ß/g, 'ss').replace(/([aou])e/g, '$1').replace(/\s+/g, ' ').trim();
/** Strenge Form für Namen: „Joe“ und „Jo“ bleiben verschieden. */
export const schl = s => (s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
export const linksIn = t => [...(t || '').matchAll(LINK)].map(m => m[1].trim());
export const tagsIn = t => [...(t || '').matchAll(TAG)].map(m => m[1]);
export const schlicht = t => (t || '').replace(LINK, (_, a, b) => b || a).replace(/(\*\*|==|~~|`)/g, '');
export const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Stellen, an denen einer der Namen steht, ohne schon verlinkt zu sein. Ein Genitiv-s zählt mit. */
export function erwaehnungen(text, namen) {
  const n = namen.filter(x => x.length >= 3).sort((a, b) => b.length - a.length);
  if (!text || !n.length) return [];
  const gesperrt = [...text.matchAll(/\[\[.*?\]\]|https?:\/\/\S+|`[^`]*`/g)].map(m => [m.index, m.index + m[0].length]);
  const re = new RegExp(`(?<![\\p{L}\\d#])(${n.map(rx).join('|')})(?=s?(?![\\p{L}\\d]))`, 'giu');
  return [...text.matchAll(re)].map(m => ({ von: m.index, bis: m.index + m[0].length, text: m[0] }))
    .filter(m => !gesperrt.some(([a, b]) => m.von < b && m.bis > a));
}
export function verlinke(text, namen, ziel) {
  const m = erwaehnungen(text, namen)[0];
  if (!m) return text;
  const innen = falte(m.text) === falte(ziel) && m.text === ziel ? ziel : `${ziel}|${m.text}`;
  return text.slice(0, m.von) + `[[${innen}]]` + text.slice(m.bis);
}
const STOPP = new Set(falte(`aber alle allem allen aller alles also andere anderen auch auf aus bei beim bin bis bist damit dann das dass dein deine dem den denn der des dessen die dies diese diesem diesen dieser dieses doch dort durch ein eine einem einen einer eines einfach etwas euch euer fuer für gegen gewesen habe haben hat hatte hatten hier hinter ich ihm ihn ihnen ihr ihre ihrem ihren immer indem ist jede jeden jeder jedes jetzt kann kein keine keinen können könnte machen mal man manche mehr mein meine meinem meinen mich mir mit muss müssen nach nicht nichts noch nun nur oder ohne schon sehr sein seine seinem seinen sich sie sind soll sollte sondern sonst über und uns unser unsere unter viel viele vom von vor war waren was weil weiter welche wenn wer werde werden wie wieder will wir wird wo wurde wurden würde zum zur zwar zwischen heute morgen gestern woche monat uhr the and for with that this neue neuen neuer gut etwa erst eher ganz gibt geht`).split(' '));
const stamm = w => w.length > 6 ? w.replace(/(ungen|en|er|es|em|e|n|s)$/, '') : w.length > 4 ? w.replace(/(e|n|s)$/, '') : w;
export const begriffe = t => falte(schlicht(t)).split(/[^a-z0-9]+/).filter(w => w.length > 3 && !STOPP.has(w) && !/^\d+$/.test(w)).map(stamm);

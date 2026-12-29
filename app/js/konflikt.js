// Konflikte zeigen und lösen. Beide Fassungen bleiben, bis der Nutzer entscheidet.
import { h, knopf, hinweis } from './ui.js';
import { aendere, setzeFelder, recs, letzterSchritt } from './speicher.js';
import { FELDNAMEN } from './zusammenfuehren.js';
import { neuerBlock, eintrag, titelVon, STATUS, PSTATUS, TYPEN } from './modell.js';
import { vorZeit, wdhText } from './datum.js';

const zeig = (f, w) => w == null || w === '' ? 'leer' : f === 'projekt' || f === 'e' ? titelVon(eintrag(w)) : f === 'status' ? STATUS[w] || PSTATUS[w] || w : f === 'typ' ? TYPEN[w] : f === 'wdh' ? wdhText(w) : f === 'faellig' ? w.split('-').reverse().join('.') : String(w);
export function konfliktHinweis(r) {
  const k = r.konflikte?.[0], loese = (f, name) => { aendere(name, f); hinweis('Entschieden. Die andere Fassung steht im Verlauf.', letzterSchritt()); };
  const rest = () => { const l = recs.get(r.id).konflikte.slice(1); return l.length ? l : undefined; };
  if (r.loeschVorschlag) return h('div', { class: 'konflikt' }, h('p', {}, `Auf einem anderen Gerät ${vorZeit(r.loeschVorschlag.am)} gelöscht, danach oder zeitgleich aber geändert. Deshalb ist es noch da.`),
    h('div', { class: 'knoepfe' }, knopf('Behalten', () => loese(() => setzeFelder(r.id, { loeschVorschlag: undefined }), 'Behalten'), 'haupt klein'), knopf('Löschen', () => loese(() => setzeFelder(r.id, { loeschVorschlag: undefined, geloescht: Date.now() }), 'Löschung bestätigt'), 'klein')));
  if (!k) return null;
  const text = k.feld === 'text';
  return h('div', { class: 'konflikt' }, h('p', {}, h('b', {}, `${FELDNAMEN[k.feld] || k.feld} auf zwei Geräten geändert. Welche Fassung gilt?`)),
    h('div', { class: 'fassungen' }, h('div', {}, h('small', {}, 'Diese Fassung'), h('p', {}, zeig(k.feld, r[k.feld]))), h('div', {}, h('small', {}, `Andere Fassung, ${vorZeit(k.am)}`), h('p', {}, zeig(k.feld, k.wert)))),
    h('div', { class: 'knoepfe' }, knopf('Diese behalten', () => loese(() => setzeFelder(r.id, { konflikte: rest() }), 'Konflikt gelöst'), 'haupt klein'),
      knopf('Andere nehmen', () => loese(() => setzeFelder(r.id, { [k.feld]: k.wert ?? undefined, konflikte: rest() }), 'Konflikt gelöst'), 'klein'),
      text && knopf('Beide als getrennte Absätze', () => loese(() => { setzeFelder(r.id, { konflikte: rest() }); neuerBlock(r.e, { art: r.art, ein: r.ein, text: k.wert }, r.id); }, 'Konflikt gelöst'), 'klein')));
}

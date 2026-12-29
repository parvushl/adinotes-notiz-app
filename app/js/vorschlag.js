// Vorschlagsleiste: Die App schlägt vor, der Nutzer entscheidet.
import { h, knopf } from './ui.js';
import { erkenne, aufgabeText } from './erkennung.js';
import { ziele, titelVon, typName, eintrag } from './modell.js';
import { meta, merke } from './speicher.js';

/** Zählt nur auf diesem Gerät mit, welche Vorschläge angenommen werden (Alltagstest). */
export function zaehle(art, ja) {
  const z = structuredClone(meta.vorschlaege || {}); (z[art] ||= { ja: 0, nein: 0 })[ja ? 'ja' : 'nein']++; merke('vorschlaege', z);
}
export function chipsVon(v) {
  return [v.projektNeu && ['projektNeu', `Projekt „${v.projektNeu}“`, 'Projekt'], v.aufgabe && ['aufgabe', aufgabeText(v.aufgabe), 'Aufgabe'],
    ...v.bekannt.map(z => [z.id, `${typName(z)}: ${titelVon(z)}`, 'Verbindung']), v.personNeu && ['personNeu', `Neue Person: ${v.personNeu}`, 'Person']].filter(Boolean);
}
export function chips(v, aus, neu) {
  return chipsVon(v).map(([k, t]) => h('button', { type: 'button', class: `chip${aus.has(k) ? ' aus' : ''}`, 'aria-pressed': String(!aus.has(k)), onpointerdown: e => e.preventDefault(), onclick: () => { aus.has(k) ? aus.delete(k) : aus.add(k); neu(); } }, t));
}
export const zaehleAlle = (v, aus) => chipsVon(v).forEach(([k, , art]) => zaehle(art, !aus.has(k)));
export function passend(text, eid) {
  const e = eid && eintrag(eid), v = erkenne(text, ziele().filter(z => z.id !== eid && !text.includes(`[[${z.titel}`) && !e?.bezug?.includes(z.id) && e?.projekt !== z.id));
  return v;
}
/** ja(vorschlag, ausgeschlossene), nein() */
export function vorschlagsleiste(text, ja, nein, eid) {
  const v = passend(text || '', eid); if (!v) return null;
  const aus = new Set(), el = h('div', { class: 'vorschlag' });
  const z = () => el.replaceChildren(h('span', {}, 'Vorschlag:'), ...chips(v, aus, z), knopf('Übernehmen', () => { zaehleAlle(v, aus); ja(v, aus); }, 'klein haupt', { disabled: chipsVon(v).every(([k]) => aus.has(k)) }), knopf('Nein', () => { zaehleAlle(v, new Set(chipsVon(v).map(c => c[0]))); nein(); }, 'klein'));
  z(); return el;
}

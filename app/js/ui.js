// Bausteine der Oberfläche. Inhalte kommen nur als Textknoten ins Dokument, nie als HTML.
import { zurueck, recs } from './speicher.js';
import { finde, eintrag, titelVon } from './modell.js';
import { falte } from './text.js';

export function h(tag, eig, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(eig || {})) {
    if (v == null || v === false || (k === 'class' && !v)) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v; else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kinder.flat(9).filter(x => x != null && x !== false)); return el;
}
const PFADE = {
  stern: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z', griff: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', zu: 'M6 6l12 12M18 6L6 18',
  haken: 'M5 12.5l4.5 4.5L19 7.5', lupe: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20', links: 'M15 5l-7 7 7 7', rechts: 'M9 5l7 7-7 7',
};
export function icon(n, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `icon ${cls}`); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PFADE[n]); s.append(p); return s;
}
export const knopf = (text, onclick, cls = '', eig = {}) => h('button', { type: 'button', class: cls, onclick, ...eig }, text);
export const adresse = e => `#e-${e.id}`;
export const gehe = hash => { if (location.hash === hash) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };

/** Bereich, der sich bei Änderungen neu zeichnet, aber nie unter den Fingern des Schreibenden. */
export function abschnitt(cls, zeichne) {
  const el = h('section', { class: cls, 'data-abs': '' });
  const tippt = () => { const a = document.activeElement; return a && el.contains(a) && a.matches('textarea, input:not([type=checkbox]), select'); };
  let offen = false;
  el._neu = () => {
    if (tippt()) { offen = true; return; }
    offen = false; const k = [zeichne()].flat(9).filter(Boolean);
    el.replaceChildren(...k); el.hidden = !k.length;
  };
  el.addEventListener('focusout', () => setTimeout(() => offen && el.isConnected && el._neu(), 60));
  el._neu(); return el;
}
export const allesNeu = () => document.querySelectorAll('[data-abs]').forEach(a => a.isConnected && a._neu());

// ---- Hinweis mit Rückgängig ---------------------------------------------------
let uhr;
export function hinweis(text, schritt) {
  const t = document.getElementById('hinweis'); clearTimeout(uhr);
  t.replaceChildren(h('span', {}, text), ...(schritt ? [knopf('Rückgängig', () => { zurueck(schritt); t.hidden = true; })] : []));
  t.hidden = false; uhr = setTimeout(() => { t.hidden = true; }, schritt ? 8000 : 4500);
}
// ---- Dialoge ------------------------------------------------------------------
export function dialog(titel, inhalt, { breit } = {}) {
  const d = h('dialog', { class: breit ? 'breit' : '', 'aria-label': titel });
  const zu = () => d.close();
  d.append(h('header', {}, h('h2', {}, titel), h('button', { type: 'button', class: 'still', 'aria-label': 'Schließen', onclick: zu }, icon('zu'))), ...[typeof inhalt === 'function' ? inhalt(zu) : inhalt].flat(9).filter(Boolean));
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) zu(); });
  document.body.append(d); d.showModal(); return d;
}
export const frage = (titel, text, ja, gefahr) => new Promise(ok => {
  const d = dialog(titel, zu => [h('p', {}, text), h('div', { class: 'knoepfe' }, knopf(ja, () => { ok(true); zu(); }, gefahr ? 'gefahr' : 'haupt'), knopf('Abbrechen', zu))]);
  d.addEventListener('close', () => ok(false));
});
/** Auswahl mit Suchfeld. optionen(q) liefert [{name, neben, wert}]. */
export const waehle = (titel, optionen, platzhalter = 'Suchen') => new Promise(ok => {
  const d = dialog(titel, zu => {
    const l = h('div', { class: 'wahl' }), f = h('input', { type: 'search', id: 'wahl-suche', placeholder: platzhalter, 'aria-label': platzhalter, autocomplete: 'off' });
    const z = () => l.replaceChildren(...optionen(f.value.trim()).slice(0, 30).map(o => knopf([h('b', {}, o.name), o.neben && h('small', {}, o.neben)], () => { ok(o.wert); zu(); })));
    f.addEventListener('input', z); f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); l.firstChild?.click(); } }); z(); return [f, l];
  });
  d.addEventListener('close', () => ok(null));
});
export async function kopiere(text, was = 'Kopiert') {
  try { await navigator.clipboard.writeText(text); hinweis(`${was}.`); }
  catch { dialog('Zum Kopieren', [h('p', {}, 'Dieser Browser erlaubt kein automatisches Kopieren. Bitte den Text markieren.'), h('textarea', { rows: 8, readonly: true, class: 'feld', onfocus: e => e.target.select() }, text)]); }
}
export function ladeHerunter(blob, name) {
  const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
}
export function wachse(t) { const f = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }; t.addEventListener('input', f); requestAnimationFrame(f); return t; }

// ---- Text mit Verlinkungen ------------------------------------------------------
const FORM = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|==([^=\n]+)==|(?<![\p{L}\d*])\*([^*\s][^*\n]*)\*|\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]*))?\]\]|\(\(([a-z0-9-]{6,40})\)\)|(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]])|(?<![\p{L}\d&/#])#(\p{L}[\p{L}\d_/-]*)/gu;
export function formatiere(text) {
  const aus = []; let i = 0;
  for (const m of (text || '').matchAll(FORM)) {
    if (m.index > i) aus.push(text.slice(i, m.index)); i = m.index + m[0].length;
    if (m[1]) aus.push(h('code', {}, m[1])); else if (m[2]) aus.push(h('strong', {}, ...formatiere(m[2]))); else if (m[3]) aus.push(h('s', {}, ...formatiere(m[3])));
    else if (m[4]) aus.push(h('mark', {}, ...formatiere(m[4]))); else if (m[5]) aus.push(h('em', {}, ...formatiere(m[5])));
    else if (m[6]) aus.push(verweis(m[6].trim(), m[7]));
    else if (m[8]) { const b = recs.get(m[8]), e = b && eintrag(b.e); aus.push(e && !b.geloescht ? h('a', { class: 'link absatz', href: adresse(e), title: `Absatz aus: ${titelVon(e)}` }, (b.text || titelVon(e)).replace(/\[\[|\]\]/g, '').slice(0, 120)) : h('span', { class: 'fehlt' }, 'Absatz fehlt')); }
    else if (m[9]) aus.push(h('a', { href: m[9], target: '_blank', rel: 'noopener noreferrer' }, m[9].replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')));
    else aus.push(h('a', { class: 'tag', href: '#suche', onclick: e => { e.preventDefault(); dispatchEvent(new CustomEvent('suche', { detail: `#${m[10]}` })); } }, `#${m[10]}`));
  }
  if (i < (text || '').length) aus.push(text.slice(i)); return aus;
}
function verweis(name, anzeige) {
  const e = finde(name);
  if (e) return h('a', { class: 'link', href: adresse(e) }, anzeige || name);
  return h('a', { class: 'link neu', href: '#', title: 'Hat noch keine Seite', onclick: ev => { ev.preventDefault(); ev.stopPropagation(); dispatchEvent(new CustomEvent('anlegen', { detail: name })); } }, anzeige || name);
}
/** Hebt Suchworte hervor. */
export function hebeHervor(text, worte) {
  if (!worte.length) return [text];
  return text.split(/([\p{L}\d]+)/u).map(t => t && worte.some(w => falte(t).startsWith(w)) ? h('mark', {}, t) : t);
}

// ---- Ziehen, mit Maus wie mit Finger ---------------------------------------------
/** Zieht ein Element an seinem Griff. ziel(x, y) liefert das Ziel unter dem Zeiger, ab(ziel) schließt ab. */
export function ziehbar(griff, el, { ziel, ab, tippen }) {
  griff.addEventListener('pointerdown', ev => {
    if (ev.button) return; ev.preventDefault();
    const x0 = ev.clientX, y0 = ev.clientY; let zieht = false, z = null, geist = null, lauf = 0, letzt = ev;
    const zeige = () => { const n = ziel(letzt.clientX, letzt.clientY); if (z && z !== n) z.weg(); if (n && z !== n) n.an(); z = n; };
    const roll = () => { const r = 70, y = letzt.clientY, v = y < r + 60 && y < y0 - 30 ? -9 : y > innerHeight - r - 60 && y > y0 + 30 ? 9 : 0; if (v) { scrollBy(0, v); zeige(); } lauf = requestAnimationFrame(roll); };
    const geh = e => {
      letzt = e; if (!zieht && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
      if (!zieht) { zieht = true; const b = el.getBoundingClientRect(); geist = el.cloneNode(true); geist.className += ' geist'; geist.style.width = `${b.width}px`; geist.style.left = `${b.left - x0}px`; geist.style.top = `${b.top - y0}px`; document.body.append(geist); el.classList.add('gezogen'); roll(); }
      geist.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; zeige();
    };
    const ende = e => {
      removeEventListener('pointermove', geh); removeEventListener('pointerup', ende); removeEventListener('pointercancel', ende); cancelAnimationFrame(lauf); geist?.remove(); el.classList.remove('gezogen'); z?.weg();
      if (e.type === 'pointerup') { if (!zieht) tippen?.(); else if (z) ab(z); }
    };
    addEventListener('pointermove', geh); addEventListener('pointerup', ende); addEventListener('pointercancel', ende);
  });
}

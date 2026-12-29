// Ein Eintrag mit Eigenschaften, Blöcken, Verbindungen. Dieselbe Darstellung in jeder Liste und auf der eigenen Seite.
import { recs, aendere, setzeFelder, letzterSchritt, verlaufVon, vorAbgleich } from './speicher.js';
import * as M from './modell.js';
import { h, icon, knopf, abschnitt, formatiere, wachse, waehle, hinweis, kopiere, adresse, dialog } from './ui.js';
import { editor, haken, vorlageWahl } from './editor.js';
import { konfliktHinweis } from './konflikt.js';
import { iso, plus, montag, kurz, lang, vorZeit, wdhText, ausIso } from './datum.js';
import { falte, schlicht } from './text.js';
import { lesbar } from './markdown.js';

export const neben = e => {
  if (e.typ === 'aufgabe') return [e.faellig && `${e.status !== 'erledigt' && e.faellig < iso() ? 'überfällig, ' : ''}${kurz(e.faellig)}${e.zeit ? ` ${e.zeit}` : ''}`, e.wdh && wdhText(e.wdh), !['offen', 'erledigt'].includes(e.status) && M.STATUS[e.status], e.projekt && M.eintrag(e.projekt) && M.titelVon(M.eintrag(e.projekt))].filter(Boolean).join(' · ');
  if (e.typ === 'projekt') { const o = M.offen().filter(a => a.projekt === e.id).length; return [M.PSTATUS[e.status], o ? `${o} offen` : 'nichts offen', e.faellig && `Frist ${kurz(e.faellig)}`].filter(Boolean).join(' · '); }
  if (e.typ === 'thema') { const n = M.rueckverweise(e.id).length; return `${e.art || 'Thema'} · ${!n ? 'noch keine Einträge' : n === 1 ? 'ein Eintrag' : `${n} Einträge`}`; }
  return [M.typName(e), kurz(e.datum || iso(new Date(e.erstellt)))].join(' · ');
};
export const stern = e => h('button', { type: 'button', class: `stern${e.fav ? ' an' : ''}`, 'aria-pressed': String(!!e.fav), 'aria-label': e.fav ? 'Favorit entfernen' : 'Als Favorit merken', onclick: ev => { ev.stopPropagation(); setzeFelder(e.id, { fav: e.fav ? undefined : true }); } }, icon('stern'));

// ---- Listenzeile: Antippen klappt den Inhalt direkt darunter auf ------------------
const offen = new Map();
export function zeile(e, liste, { grund, extra } = {}) {
  const key = `${liste}:${e.id}`, auf = offen.has(key), titel = M.titelVon(e), leer = e.tagesnotiz ? lang(e.datum) : titel;
  const li = h('li', { class: `zeile ${e.typ}${auf ? ' auf' : ''}${e.typ === 'aufgabe' && e.status !== 'erledigt' && e.faellig < iso() ? ' spaet' : ''}`, 'data-id': e.id },
    h('div', { class: 'kopfzeile' }, e.typ === 'aufgabe' ? haken(e) : h('i', { class: 'punkt', 'aria-hidden': 'true' }),
      h('button', { type: 'button', class: 'titel', 'aria-expanded': String(auf), onclick: () => { if (offen.has(key)) { schliesse(key); } else offen.set(key, detail(e.id)); li.replaceWith(zeile(M.eintrag(e.id), liste, { grund, extra })); } },
        h('span', { class: e.status === 'erledigt' ? 'fertig' : '' }, leer), h('small', {}, grund || neben(e))), stern(e)),
    extra, auf && h('div', { class: 'aufgeklappt' }, offen.get(key)));
  return li;
}
const schliesse = k => { offen.get(k)?.querySelectorAll('.editor').forEach(x => x._ende()); offen.delete(k); };
export const alleZu = () => [...offen.keys()].forEach(schliesse);
export const liste = (l, name, f) => h('ul', { class: 'liste' }, l.map(e => zeile(e, name, f?.(e))));

function detail(id) {
  return h('div', { class: 'detail' }, eigenschaften(id, true), abschnitt('', () => { const e = M.eintrag(id); return (e?.konflikte || e?.loeschVorschlag) && konfliktHinweis(e); }), editor(id),
    abschnitt('mehr', () => { const e = M.eintrag(id); if (!e) return null; const n = M.rueckverweise(id).length; return h('a', { class: 'ganz', href: adresse(e) }, n ? `Ganze Seite mit ${n === 1 ? 'einer Verbindung' : `${n} Verbindungen`}` : 'Ganze Seite'); }));
}
// ---- Eigenschaften ----------------------------------------------------------------
function feld(name, el) { return h('label', { class: 'eig' }, h('span', {}, name), el); }
const auswahl = (id, werte, wert, onchange) => h('select', { id, onchange: e => { const v = e.target.value; e.target.blur(); onchange(v); } }, Object.entries(werte).map(([k, n]) => h('option', { value: k, selected: k === wert }, n)));
function eingabe(id, art, wert, sichere, mehr = {}) { return h('input', { id, type: art, value: wert || '', onchange: e => sichere(e.target.value.trim()), ...mehr }); }

export function eigenschaften(id, mitTitel) {
  const setze = f => setzeFelder(id, f);
  return abschnitt('eigenschaften', () => {
    const e = M.eintrag(id); if (!e || e.geloescht) return null; const p = `${id}-`, h0 = iso();
    const datumsfeld = name => feld(name, eingabe(p + 'faellig', 'date', e.faellig, v => setze({ faellig: v || undefined, ...(v ? {} : { zeit: undefined, wdh: undefined }) })));
    return [mitTitel && titelfeld(e),
      e.typ === 'aufgabe' && h('div', { class: 'schnell' }, [['Heute', h0], ['Morgen', plus(h0, 1)], ['Nächste Woche', plus(montag(h0), 7)]].map(([n, d]) => knopf(n, () => setze({ faellig: d }), `chip${e.faellig === d ? '' : ' aus'}`)), e.faellig && knopf('Ohne Datum', () => setze({ faellig: undefined, zeit: undefined, wdh: undefined }), 'chip aus')),
      h('div', { class: 'raster' },
        feld('Art', e.tagesnotiz ? h('output', {}, 'Tagesnotiz') : auswahl(p + 'typ', M.TYPEN, e.typ, v => { M.wechsleTyp(id, v); hinweis(`Jetzt: ${M.TYPEN[v]}.`, letzterSchritt()); })),
        e.typ === 'aufgabe' && feld('Status', auswahl(p + 'status', M.STATUS, e.status, v => M.setzeStatus(id, v))),
        e.typ === 'projekt' && feld('Status', auswahl(p + 'status', M.PSTATUS, e.status, v => setze({ status: v }))),
        e.typ === 'thema' && feld('Genauer', auswahl(p + 'art', { Person: 'Person', Thema: 'Thema', Ort: 'Ort' }, e.art || 'Thema', v => setze({ art: v }))),
        e.typ === 'aufgabe' && [datumsfeld('Fällig am'), e.faellig && feld('Uhrzeit', eingabe(p + 'zeit', 'time', e.zeit, v => setze({ zeit: v || undefined }))),
          e.faellig && feld('Wiederholen', auswahl(p + 'wdh', { '': 'Nie', tag1: 'Jeden Tag', woche1: 'Jede Woche', woche2: 'Alle zwei Wochen', monat1: 'Jeden Monat', jahr1: 'Jedes Jahr', ...(e.wdh ? { [e.wdh.einheit + e.wdh.n]: wdhText(e.wdh)[0].toUpperCase() + wdhText(e.wdh).slice(1) } : {}) }, e.wdh ? e.wdh.einheit + e.wdh.n : '', v => { const m = /^(\D+)(\d+)$/.exec(v); setze({ wdh: m ? { einheit: m[1], n: +m[2] } : undefined }); }))],
        e.typ === 'projekt' && datumsfeld('Frist'),
        !['projekt', 'thema'].includes(e.typ) && !e.tagesnotiz && feld('Projekt', knopf(e.projekt && M.eintrag(e.projekt) ? M.titelVon(M.eintrag(e.projekt)) : 'Keines', () => projektWahl(id), 'wahlknopf')),
        e.typ === 'recherche' && feld('Quelle', eingabe(p + 'quelle', 'text', e.quelle, v => setze({ quelle: v || undefined }), { placeholder: 'Adresse, Buch, Gespräch' })),
        feld('Tags', eingabe(p + 'tags', 'text', (e.tags || []).join(', '), v => { const t = [...new Set(v.split(/[,;]+/).map(x => x.trim().replace(/^#/, '').replace(/\s+/g, '-')).filter(Boolean))]; setze({ tags: t.length ? t : undefined }); }, { placeholder: 'mit Komma trennen', autocapitalize: 'off' }))),
      e.typ === 'projekt' && feld('Ziel', h('textarea', { id: p + 'ziel', rows: 2, placeholder: 'Woran erkennst du, dass es fertig ist?', onchange: x => setze({ ziel: x.target.value.trim() || undefined }) }, e.ziel || '')),
      e.quelle && /^https?:\/\//.test(e.quelle) && h('p', { class: 'quelle' }, ...formatiere(e.quelle)),
      e.bezug?.filter(z => M.eintrag(z)).length ? h('p', { class: 'bezug' }, 'Verbunden mit ', e.bezug.map(M.eintrag).filter(z => z && !z.geloescht).map(z => h('span', { class: 'chip fest' }, h('a', { href: adresse(z) }, M.titelVon(z)), h('button', { type: 'button', 'aria-label': `Verbindung zu ${M.titelVon(z)} lösen`, onclick: () => { const b = e.bezug.filter(x => x !== z.id); setze({ bezug: b.length ? b : undefined }); } }, icon('zu'))))) : null];
  });
}
function titelfeld(e) {
  if (e.tagesnotiz) return h('p', { class: 'titeltext' }, lang(e.datum));
  let uhr; const f = wachse(h('textarea', { id: `${e.id}-titel`, class: 'titelfeld', rows: 1, 'aria-label': 'Titel', placeholder: 'Titel' })); f.value = e.titel || '';
  const s = () => { clearTimeout(uhr); if (f.isConnected) M.benenne(e.id, f.value); };
  f.addEventListener('change', s); f.addEventListener('keydown', x => { if (x.key === 'Enter') { x.preventDefault(); f.blur(); } });
  const los = vorAbgleich(() => f.isConnected ? document.activeElement === f && s() : los());
  return f;
}
async function projektWahl(id) {
  const z = await waehle('Projekt', q => { const l = M.eintraege().filter(e => e.typ === 'projekt' && falte(e.titel).includes(falte(q))).map(e => ({ name: M.titelVon(e), neben: M.PSTATUS[e.status], wert: e.id })); if (q && !M.finde(q)) l.push({ name: q, neben: 'neu anlegen', wert: { neu: q } }); if (M.eintrag(id).projekt) l.push({ name: 'Keines', wert: 'leer' }); return l; }, 'Suchen oder neu benennen');
  if (z) aendere('Projekt geändert', () => setzeFelder(id, { projekt: z === 'leer' ? undefined : z.neu ? M.neu('projekt', z.neu).id : z }));
}
// ---- Eigene Seite ------------------------------------------------------------------
export function seite(id) {
  const e0 = M.eintrag(id); if (!e0) return h('div', { class: 'seite' }, h('h1', {}, 'Nicht gefunden'), h('p', {}, 'Dieser Eintrag ist auf diesem Gerät nicht vorhanden. Er wurde endgültig gelöscht oder noch nicht abgeglichen.'));
  const s = (titel, f, cls = '') => abschnitt(cls, () => { const e = M.eintrag(id); if (!e || e.geloescht) return null; const k = f(e); return k && (!Array.isArray(k) || k.length) ? [titel && h('h2', {}, titel), k] : null; });
  const ed = editor(id);
  return h('article', { class: `seite eintrag ${e0.typ}` },
    abschnitt('', () => { const e = M.eintrag(id); return e.geloescht ? h('div', { class: 'konflikt' }, h('p', {}, `Im Papierkorb seit ${kurz(iso(new Date(e.geloescht)))}. Nach 30 Tagen wird der Inhalt endgültig entfernt.`), knopf('Wiederherstellen', () => setzeFelder(id, { geloescht: undefined }), 'haupt klein')) : h('div', { class: 'eintragkopf' }, titelfeld(e), stern(e)); }),
    abschnitt('', () => { const e = M.eintrag(id); return (e.konflikte || e.loeschVorschlag) && konfliktHinweis(e); }),
    h('div', { class: 'zwei' }, h('div', {}, eigenschaften(id), ed,
      s('Aufgaben', e => e.typ === 'projekt' && projektAufgaben(e)),
      s('Geschichte', e => ['projekt', 'thema'].includes(e.typ) && geschichte(e))),
    h('aside', {},
      s('Noch nicht verbunden', e => ['projekt', 'thema', 'recherche'].includes(e.typ) && erwaehnt(e), 'betont'),
      s('Erwähnt in', e => !['projekt', 'thema'].includes(e.typ) && rueck(e)),
      s('Notizen', e => e.typ === 'projekt' && notizen(e)),
      s('Könnte dazu passen', e => { const l = M.aehnliche(id); return l.length && h('ul', { class: 'liste' }, l.map(x => zeile(x.e, `aehn-${id}`, { grund: `gemeinsam: ${x.worte.join(', ')}`, extra: knopf('Verbinden', () => { setzeFelder(id, { bezug: [...(M.eintrag(id).bezug || []), x.e.id] }); hinweis('Verbunden.', letzterSchritt()); }, 'klein') }))); }),
      s(null, e => h('div', { class: 'menue' }, knopf('Vorlage einsetzen', () => vorlageWahl(id)), knopf('Früherer Stand', () => verlauf(id)), knopf('Als Text kopieren', () => kopiere(lesbar(e, M.bloecke(id), x => recs.get(x)))),
        !e.tagesnotiz && knopf(e.vorlage ? 'Keine Vorlage mehr' : 'Als eigene Vorlage merken', () => { setzeFelder(id, { vorlage: e.vorlage ? undefined : true }); hinweis(e.vorlage ? 'Wieder ein normaler Eintrag.' : 'Als Vorlage gemerkt. Erscheint nicht mehr in den Listen.', letzterSchritt()); }),
        knopf('Löschen', () => { M.loesche(id); const x = letzterSchritt(); history.length > 1 ? history.back() : location.hash = '#heute'; hinweis('In den Papierkorb gelegt.', x); }, 'gefahr'))))));
}
function projektAufgaben(p) {
  const l = M.aufgaben().filter(a => a.projekt === p.id), o = M.offen().filter(a => a.projekt === p.id), f = l.filter(a => a.status === 'erledigt').sort((a, b) => b.erledigtAm - a.erledigtAm);
  const neu = h('input', { id: `neu-${p.id}`, class: 'feld', placeholder: 'Nächster Schritt', 'aria-label': 'Neue Aufgabe in diesem Projekt', onkeydown: e => { if (e.key === 'Enter' && neu.value.trim()) { const t = neu.value; neu.value = ''; neu.blur(); M.neu('aufgabe', t, { projekt: p.id }); setTimeout(() => document.getElementById(`neu-${p.id}`)?.focus(), 80); } } });
  return [l.length ? h('div', { class: 'fortschritt', role: 'img', 'aria-label': `${f.length} von ${l.length} erledigt` }, (() => { const b = h('i'); b.style.width = `${f.length / l.length * 100}%`; return b; })(), h('span', {}, `${f.length} von ${l.length} erledigt`)) : null, liste(o, `p-${p.id}`), neu, f.length ? h('details', {}, h('summary', {}, `Erledigt (${f.length})`), liste(f, `pf-${p.id}`)) : null];
}
function notizen(p) { const l = M.rueckverweise(p.id).filter(x => x.e.typ !== 'aufgabe'); return l.length && liste(l.map(x => x.e), `n-${p.id}`); }
function geschichte(e) {
  const l = M.geschichte(e.id); if (!l.length) return h('p', { class: 'ruhig' }, `Hier sammelt sich von selbst alles, was „${M.titelVon(e)}“ erwähnt.`);
  const tage = new Map(); for (const x of l) tage.has(x.tag) ? tage.get(x.tag).push(x) : tage.set(x.tag, [x]);
  return h('ol', { class: 'geschichte' }, [...tage].map(([t, x]) => h('li', {}, h('time', { datetime: t }, abstandTag(t)), h('ul', {}, x.map(y => h('li', { class: y.was === 'erledigt' ? 'done' : '' }, h('a', { href: adresse(y.e) }, y.e.tagesnotiz ? 'Tagesnotiz' : M.titelVon(y.e)), h('small', {}, y.e.tagesnotiz ? '' : ` ${y.was}`), y.text && h('p', {}, ...formatiere(y.text))))))));
}
const abstandTag = t => { const d = ausIso(t); return `${kurz(t)}${!/\d/.test(kurz(t)) && d ? `, ${t.slice(8)}.${t.slice(5, 7)}.` : ''}`; };
function rueck(e) { const l = M.rueckverweise(e.id); return l.length && h('ul', { class: 'liste' }, l.map(x => zeile(x.e, `r-${e.id}`, { extra: x.stellen.filter(s => s.b?.text).map(s => h('p', { class: 'stelle' }, ...formatiere(s.b.text))) }))); }
export function erwaehnt(z) {
  const l = M.unverbunden(z); if (!l.length) return null; const n = new Set(l.map(x => x.e.id)).size;
  return [h('p', {}, `„${M.titelVon(z)}“ steht schon in ${n === 1 ? 'einem Eintrag' : `${n} Einträgen`}, ohne verbunden zu sein.`), h('ul', { class: 'stellen' }, l.slice(0, 6).map(x => h('li', {}, h('a', { href: adresse(x.e) }, x.e.tagesnotiz ? lang(x.e.datum) : M.titelVon(x.e)), h('p', {}, schlicht(x.r.k === 'e' ? x.r.titel : x.r.text).slice(0, 180)), l.length > 1 && knopf('Nur hier verbinden', () => { M.verbinde(z, [x]); hinweis('Verbunden.', letzterSchritt()); }, 'klein')))),
    h('div', { class: 'knoepfe' }, knopf(l.length === 1 ? 'Verbinden' : 'Alle verbinden', () => { M.verbinde(z, l); hinweis(l.length === 1 ? 'Verbunden.' : `${l.length} Stellen verbunden.`, letzterSchritt()); }, 'haupt klein'), knopf('Nicht verbinden', () => { M.nichtVerbinden(z, l); hinweis('Diese Stellen werden nicht mehr vorgeschlagen.', letzterSchritt()); }, 'klein'))];
}
async function verlauf(id) {
  const l = (await verlaufVon(id)).filter(v => !v.rec.leer), art = v => v.rec.k === 'e' ? 'Eigenschaften und Titel' : 'Absatz';
  dialog('Früherer Stand', zu => [h('p', { class: 'ruhig' }, 'Gilt für dieses Gerät und reicht 90 Tage zurück. Zurückholen ersetzt nur die eine Stelle.'), l.length ? h('ul', { class: 'verlauf' }, l.slice(0, 80).map(v => h('li', {}, h('small', {}, `${vorZeit(v.am)} · ${v.grund} · ${art(v)}`), h('p', {}, (v.rec.k === 'e' ? [v.rec.titel, M.STATUS[v.rec.status] || M.PSTATUS[v.rec.status], v.rec.faellig && kurz(v.rec.faellig)].filter(Boolean).join(' · ') : v.rec.text) || (v.rec.k === 'b' ? 'leerer Absatz' : 'ohne Titel')), knopf('Zurückholen', () => {
    const { rev, mod, dev, ...alt } = v.rec, jetzt = recs.get(v.rid); aendere('Früherer Stand', () => setzeFelder(v.rid, { ...Object.fromEntries(Object.keys(jetzt).filter(k => !['rev', 'mod', 'dev'].includes(k)).map(k => [k, undefined])), ...alt, ord: jetzt.ord })); zu(); hinweis('Zurückgeholt.', letzterSchritt()); }, 'klein')))) : h('p', {}, 'Es gibt noch keinen früheren Stand.')], { breit: true });
}

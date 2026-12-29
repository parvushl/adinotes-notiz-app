// Die fünf Bereiche und die Suche. Jeder ist nur eine andere Sicht auf dieselben Einträge.
import { aendere, setzeFelder, letzterSchritt, meta, merke } from './speicher.js';
import * as M from './modell.js';
import { h, icon, knopf, abschnitt, wachse, hinweis, adresse, ziehbar, hebeHervor, gehe } from './ui.js';
import { zeile, liste, neben, erwaehnt } from './eintrag.js';
import { editor } from './editor.js';
import { passend, chips, chipsVon, zaehleAlle, vorschlagsleiste } from './vorschlag.js';
import { suche } from './suche.js';
import { falte } from './text.js';
import { iso, plus, plusMonate, montag, lang, kurz, ausIso, MONATE, TAGE } from './datum.js';

// ---- Schnelleingabe ---------------------------------------------------------------
let entwurf = '';
export const setzeEntwurf = t => { entwurf = t; };
export function schnelleingabe() {
  let begonnen = 0, aus = new Set(), v = null;
  const f = wachse(h('textarea', { id: 'schnell', rows: 1, placeholder: 'Was geht dir gerade durch den Kopf?', 'aria-label': 'Schnelleingabe', enterkeyhint: 'done' })); f.value = entwurf;
  const vor = h('div', { class: 'erkannt', hidden: true }), mit = knopf('', () => fertig(true), 'mit'), ohne = knopf('Festhalten', () => fertig(false), 'fest'), kn = h('div', { class: 'knoepfe' }, mit, ohne);
  const zeig = () => {
    const t = f.value.trim(); v = t ? passend(t) : null; const alle = v ? chipsVon(v) : [], n = alle.filter(([k]) => !aus.has(k));
    vor.replaceChildren(...(v ? [h('span', {}, 'Erkannt:'), ...chips(v, aus, zeig)] : [])); vor.hidden = !v; mit.hidden = !n.length; kn.hidden = !t;
    const a = v?.aufgabe && !aus.has('aufgabe'); mit.textContent = a ? `Als ${chipsVon(v).find(c => c[0] === 'aufgabe')[1]} speichern` : v?.projektNeu ? 'Als Projekt speichern' : 'Mit Verbindung speichern';
  };
  function fertig(uebernehmen) {
    const t = f.value.trim(); if (!t) return;
    const [erste, ...rest] = t.split('\n'); let schritt, id;
    aendere('Eintrag', () => {
      // Lange erste Zeilen bleiben als Titel vollständig; weitere Zeilen werden zu Absätzen.
      id = M.neu('gedanke', erste).id; rest.filter(x => x.trim()).forEach(x => M.neuerBlock(id, { text: x.trim() }));
      if (uebernehmen && v) M.wendeAn(id, v, aus);
    });
    schritt = letzterSchritt(); if (v && uebernehmen) zaehleAlle(v, aus);
    merke('erfassungen', [...(meta.erfassungen || []), { am: Date.now(), ms: begonnen ? Date.now() - begonnen : null }].slice(-500));
    f.value = entwurf = ''; begonnen = 0; aus = new Set(); f.style.height = 'auto'; zeig(); f.focus();
    const e = M.eintrag(id); hinweis(e.typ === 'aufgabe' ? `Aufgabe gespeichert${e.faellig ? `, fällig ${kurz(e.faellig)}` : ''}.` : e.typ === 'projekt' ? 'Projekt angelegt.' : 'Festgehalten.', schritt);
  }
  f.addEventListener('input', () => { begonnen ||= Date.now(); entwurf = f.value; aus = new Set([...aus].filter(k => v && chipsVon(v).some(c => c[0] === k))); zeig(); });
  f.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return; e.preventDefault(); fertig((e.ctrlKey || e.metaKey) && !mit.hidden); });
  zeig(); return h('div', { class: 'schnelleingabe' }, f, vor, kn);
}
const nachfrage = e => !e.vAus && e.typ === 'gedanke' ? vorschlagsleiste(e.titel, (v, aus) => { M.wendeAn(e.id, v, aus); hinweis('Übernommen.', letzterSchritt()); }, () => setzeFelder(e.id, { vAus: true }), e.id) : null;

// ---- Heute -------------------------------------------------------------------------
export function heute() {
  const d = iso(), t = M.tagesnotiz(d), s = (titel, cls, f) => abschnitt(cls, () => { const k = f(); return k && [h('h2', {}, titel), k]; });
  return h('div', {}, h('header', { class: 'band' }, h('div', { class: 'innen' }, h('h1', {}, lang(d)), schnelleingabe())),
    h('div', { class: 'innen heute' },
      h('div', {},
        rueckblick(d),
        abschnitt('faellig', () => { const { faellig, erledigt } = M.cockpit(d); return [h('h2', {}, 'Heute fällig'), faellig.length ? liste(faellig, 'faellig') : h('p', { class: 'ruhig' }, erledigt.length ? 'Alles für heute erledigt.' : 'Heute ist nichts fällig.'), erledigt.length ? h('details', { class: 'erledigt' }, h('summary', {}, erledigt.length === 1 ? 'Eine Aufgabe heute erledigt' : `${erledigt.length} Aufgaben heute erledigt`), liste(erledigt, 'erledigt')) : null]; }),
        h('section', { class: 'tagesnotiz' }, h('h2', {}, 'Tagesnotiz'), editor(t.id, { platz: 'Gedanken und Ereignisse des Tages' })),
        s('Heute erfasst', '', () => { const l = M.eintraege().filter(e => e.typ !== 'aufgabe' && !e.tagesnotiz && iso(new Date(e.erstellt)) === d).sort((a, b) => b.erstellt - a.erstellt); return l.length && liste(l, 'erfasst', e => ({ extra: nachfrage(e) })); })),
      h('div', {},
        s('Projekte, die dich brauchen', '', () => { const l = M.projekteMitBedarf(d); return l.length && liste(l.map(x => x.p), 'bedarf', p => ({ grund: l.find(x => x.p === p).gruende.join(', ') })); }),
        s('Wartet auf Antwort', '', () => { const l = M.cockpit(d).wartet; return l.length && liste(l, 'wartet', a => ({ grund: `seit ${wartetSeit(a)}${a.faellig ? ` · ${neben(a)}` : ''}` })); }),
        s('Begonnen', '', () => { const l = M.cockpit(d).begonnen; return l.length && liste(l, 'begonnen'); }),
        s('Demnächst', '', () => { const l = M.offen().filter(a => a.faellig > d && a.faellig <= plus(d, 7)); return l.length && liste(l, 'bald'); }),
        s('Favoriten', '', () => { const l = M.nachMod(M.eintraege().filter(e => e.fav)); return l.length && liste(l, 'fav'); }),
        s('Weiterarbeiten', '', () => { const l = (meta.zuletzt || []).map(M.eintrag).filter(e => e && !e.geloescht && !e.vorlage && e.id !== t.id && e.status !== 'erledigt').slice(0, 5); return l.length && liste(l, 'weiter'); }))));
}
const wartetSeit = a => { const n = Math.floor((Date.now() - a.mod) / 864e5); return n < 1 ? 'heute' : n === 1 ? 'gestern' : `${n} Tagen`; };
function rueckblick(d) {
  return abschnitt('rueckblick', () => {
    if (new Date().getHours() < 17 || meta.rueckblick === d) return null;
    const { faellig, erledigt } = M.cockpit(d); if (!faellig.length && !erledigt.length) return null;
    return [h('h2', {}, 'Rückblick auf den Tag'), h('p', {}, `${erledigt.length === 1 ? 'Eine Aufgabe' : erledigt.length || 'Nichts'} erledigt${faellig.length ? `, ${faellig.length === 1 ? 'eine ist' : `${faellig.length} sind`} noch offen.` : '. Nichts ist liegen geblieben.'}`),
      h('div', { class: 'knoepfe' }, faellig.length ? knopf(faellig.length === 1 ? 'Auf morgen verschieben' : 'Alle auf morgen verschieben', () => { aendere('Auf morgen verschoben', () => faellig.forEach(a => setzeFelder(a.id, { faellig: plus(d, 1) }))); hinweis('Auf morgen verschoben.', letzterSchritt()); }, 'haupt klein') : null, knopf('Tag abschließen', async () => { await merke('rueckblick', d); document.querySelector('.rueckblick')?._neu(); }, 'klein'))];
  });
}
// ---- Notizen --------------------------------------------------------------------------
const kopf = (titel, ...mehr) => h('div', { class: 'seitenkopf' }, h('h1', {}, titel), ...mehr);
const neuKnopf = (text, f, cls = 'haupt') => knopf(text, () => { const e = f(); location.hash = adresse(e); setTimeout(() => document.querySelector('.titelfeld')?.focus(), 60); }, cls);
let nFilter = 'alle', nTag = '', nZahl = 40;
export function notizen() {
  const F = { alle: ['Alle', () => true], gedanke: ['Gedanken', e => e.typ === 'gedanke' && !e.tagesnotiz], recherche: ['Recherche', e => e.typ === 'recherche'], tage: ['Tagesnotizen', e => e.tagesnotiz] };
  return h('div', { class: 'seite' }, kopf('Notizen', neuKnopf('Neue Notiz', () => M.neu(nFilter === 'recherche' ? 'recherche' : 'gedanke', '')), knopf('Aus Vorlage', async () => { const { ausVorlage } = await import('./app.js'); ausVorlage(); })),
    abschnitt('notizliste', () => {
      const neu = () => el()._neu(), el = () => document.querySelector('.notizliste');
      const l = M.nachMod(M.eintraege().filter(e => ['gedanke', 'recherche'].includes(e.typ) && F[nFilter][1](e) && (!e.tagesnotiz || M.bloecke(e.id).some(b => b.text || b.ref)) && (!nTag || M.tagsVon(e).includes(nTag))));
      return [reiter(Object.entries(F).map(([k, [n]]) => [k, n]), nFilter, k => { nFilter = k; nZahl = 40; neu(); }), M.alleTags().length ? h('div', { class: 'tags' }, M.alleTags().slice(0, 24).map(([t, n]) => knopf(`#${t} ${n}`, () => { nTag = nTag === t ? '' : t; neu(); }, `chip${nTag === t ? '' : ' aus'}`))) : null,
        l.length ? liste(l.slice(0, nZahl), 'notizen', e => ({ extra: nachfrage(e) })) : leer(nTag ? `Keine Notiz mit #${nTag}.` : 'Noch keine Notizen. Auf der Heute-Seite reicht ein Satz.'), l.length > nZahl && knopf(`Weitere ${l.length - nZahl} zeigen`, () => { nZahl += 100; neu(); })];
    }));
}
const leer = t => h('p', { class: 'ruhig' }, t);
const reiter = (l, an, f) => h('div', { class: 'reiter', role: 'tablist' }, l.map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === an), onclick: () => f(k) }, n)));

// ---- Projekte ---------------------------------------------------------------------------
export function projekte() {
  return h('div', { class: 'seite' }, kopf('Projekte', neuKnopf('Neues Projekt', () => M.neu('projekt', ''))),
    abschnitt('', () => { const alle = M.nachMod(M.eintraege().filter(e => e.typ === 'projekt')), bedarf = new Map(M.projekteMitBedarf().map(x => [x.p.id, x.gruende])); if (!alle.length) return leer('Noch kein Projekt. Schreib in die Schnelleingabe „Projekt: Gartenhaus“, oder leg es hier an.');
      return Object.entries(M.PSTATUS).map(([s, n]) => { const l = alle.filter(p => p.status === s); return l.length ? [h('h2', {}, n), liste(l, 'projekte', p => ({ grund: [neben(p).replace(/^[^·]*· /, ''), ...(bedarf.get(p.id) || [])].join(' · '), extra: p.ziel && h('p', { class: 'stelle' }, p.ziel) }))] : null; }); }));
}
// ---- Aufgaben: Liste, Board, Kalender ------------------------------------------------------
let monat = iso().slice(0, 8) + '01', tag = null, alleErledigt = false;
export function aufgaben(ansicht = 'liste') {
  const a = ['liste', 'board', 'kalender'].includes(ansicht) ? ansicht : 'liste';
  const eingabe = h('input', { class: 'feld', id: 'neue-aufgabe', placeholder: 'Anna anrufen Freitag 14 Uhr', 'aria-label': 'Neue Aufgabe', onkeydown: async e => { if (e.key !== 'Enter' || !eingabe.value.trim()) return; const { erkenne } = await import('./erkennung.js'); const t = eingabe.value.trim(), v = erkenne(t, [])?.aufgabe; eingabe.value = ''; aendere('Aufgabe angelegt', () => M.neu('aufgabe', v?.ganz ? v.titel : t, v?.ganz ? { faellig: v.faellig, zeit: v.zeit, wdh: v.wdh } : {})); hinweis(v?.ganz && v.faellig ? `Gespeichert, fällig ${kurz(v.faellig)}.` : 'Gespeichert.', letzterSchritt()); } });
  return h('div', { class: `seite${a === 'liste' ? '' : ' weit'}` }, kopf('Aufgaben'), reiter([['liste', 'Liste'], ['board', 'Board'], ['kalender', 'Kalender']], a, k => gehe(`#aufgaben-${k}`)), eingabe, a === 'board' ? board() : a === 'kalender' ? kalender() : aufgabenliste());
}
function aufgabenliste() {
  return abschnitt('', () => { const o = M.offen(), d = iso(), w = plus(montag(d), 6), G = [['Überfällig', a => a.faellig && a.faellig < d], ['Heute', a => a.faellig === d], ['Diese Woche', a => a.faellig > d && a.faellig <= w], ['Später', a => a.faellig > w && a.faellig > d], ['Ohne Datum', a => !a.faellig]];
    const f = M.aufgaben().filter(a => a.status === 'erledigt').sort((a, b) => b.erledigtAm - a.erledigtAm);
    return [o.length ? null : leer('Keine offenen Aufgaben.'), G.map(([n, p]) => { const l = o.filter(p); return l.length ? [h('h2', { class: n === 'Überfällig' ? 'rot' : '' }, n), liste(l, 'liste')] : null; }), f.length ? h('details', {}, h('summary', {}, `Erledigt (${f.length})`), liste(f.slice(0, 100), 'liste-f')) : null]; });
}
const boardAuf = new Set();
function board() {
  return abschnitt('board', () => Object.entries(M.STATUS).map(([s, n]) => {
    const l = s === 'erledigt' ? M.aufgaben().filter(a => a.status === s).sort((a, b) => b.erledigtAm - a.erledigtAm).slice(0, alleErledigt ? 500 : 15) : M.offen().filter(a => a.status === s);
    return h('div', { class: 'spalte', 'data-status': s }, h('h2', {}, n, h('small', {}, ` ${s === 'erledigt' ? M.aufgaben().filter(a => a.status === s).length : l.length}`)), l.map(a => karte(a)), !l.length && h('p', { class: 'ruhig' }, 'Leer'));
  }));
}
function karte(a) {
  const auf = boardAuf.has(a.id), k = h('div', { class: `karte${a.status !== 'erledigt' && a.faellig < iso() ? ' spaet' : ''}` });
  const griff = h('span', { class: 'griff', 'aria-hidden': 'true' }, icon('griff'));
  ziehbar(griff, k, { ziel: (x, y) => { const s = document.elementFromPoint(x, y)?.closest('.spalte'); return s && { s: s.dataset.status, an: () => s.classList.add('drin'), weg: () => s.classList.remove('drin') }; }, ab: z => { if (z.s !== a.status) { M.setzeStatus(a.id, z.s); hinweis(`${M.STATUS[z.s]}.`, letzterSchritt()); } } });
  k.append(griff, h('button', { type: 'button', class: 'titel', 'aria-expanded': String(auf), onclick: () => { auf ? boardAuf.delete(a.id) : boardAuf.add(a.id); k.replaceWith(karte(M.eintrag(a.id))); } }, h('span', { class: a.status === 'erledigt' ? 'fertig' : '' }, M.titelVon(a)), h('small', {}, neben(a))),
    auf && h('div', { class: 'menue' }, Object.entries(M.STATUS).filter(([s]) => s !== a.status).map(([s, n]) => knopf(n, () => { M.setzeStatus(a.id, s); hinweis(`${n}.`, letzterSchritt()); }, 'klein')), h('a', { class: 'ganz', href: adresse(a) }, 'Ganze Seite')) || '');
  return k;
}
function kalender() {
  const el = abschnitt('kalender', () => {
    const start = montag(monat), d = iso(), je = new Map(), fr = new Map();
    for (const a of M.aufgaben()) if (a.faellig) (je.get(a.faellig) || je.set(a.faellig, []).get(a.faellig)).push(a);
    for (const p of M.eintraege()) if (p.typ === 'projekt' && p.faellig && p.status !== 'fertig') (fr.get(p.faellig) || fr.set(p.faellig, []).get(p.faellig)).push(p);
    const tage = []; for (let x = start; x < plusMonate(monat, 1) || tage.length % 7; x = plus(x, 1)) tage.push(x);
    const m = ausIso(monat), geh = n => { monat = n ? plusMonate(monat, n) : iso().slice(0, 8) + '01'; tag = n ? null : iso(); el._neu(); }, zellen = [];
    tage.forEach((x, i) => {
      const l = (je.get(x) || []).sort((a, b) => (a.status === 'erledigt') - (b.status === 'erledigt') || (a.zeit || '99').localeCompare(b.zeit || '99')), p = fr.get(x) || [], off = l.filter(a => a.status !== 'erledigt').length;
      zellen.push(h('button', { type: 'button', class: `tag${x === d ? ' heute' : ''}${x.slice(0, 7) !== monat.slice(0, 7) ? ' fremd' : ''}${tag === x ? ' an' : ''}`, 'aria-expanded': String(tag === x), 'aria-label': `${lang(x)}, ${off} offen`, onclick: () => { tag = tag === x ? null : x; el._neu(); } }, h('b', {}, String(ausIso(x).getDate())), h('span', { class: 'punkte' }, off || p.length ? String(off + p.length) : ''), h('span', { class: 'namen' }, [...p.map(q => h('span', { class: 'frist' }, `Frist: ${M.titelVon(q)}`)), ...l.slice(0, 4).map(a => h('span', { class: a.status === 'erledigt' ? 'fertig' : '' }, `${a.zeit ? `${a.zeit} ` : ''}${M.titelVon(a)}`)), l.length > 4 && h('span', {}, `und ${l.length - 4} weitere`)])));
      // Der Tag klappt direkt unter seiner Woche auf.
      if (i % 7 === 6 && tag && tage.slice(i - 6, i + 1).includes(tag)) zellen.push(tagesfach(tag, je.get(tag) || [], fr.get(tag) || []));
    });
    return [h('div', { class: 'monat' }, h('button', { type: 'button', class: 'still', 'aria-label': 'Voriger Monat', onclick: () => geh(-1) }, icon('links')), h('h2', {}, `${MONATE[m.getMonth()]} ${m.getFullYear()}`), h('button', { type: 'button', class: 'still', 'aria-label': 'Nächster Monat', onclick: () => geh(1) }, icon('rechts')), knopf('Heute', () => geh(0), 'klein')), h('div', { class: 'gitter' }, [1, 2, 3, 4, 5, 6, 0].map(t => h('div', { class: 'wt' }, TAGE[t].slice(0, 2))), zellen)];
  }); return el;
}
function tagesfach(t, l, p) {
  const f = h('input', { class: 'feld', id: 'tagesaufgabe', placeholder: `Aufgabe für ${lang(t)}`, 'aria-label': 'Aufgabe für diesen Tag', onkeydown: e => { if (e.key === 'Enter' && f.value.trim()) { const x = f.value; f.value = ''; f.blur(); M.neu('aufgabe', x, { faellig: t }); } } });
  return h('div', { class: 'fach' }, h('h3', {}, lang(t)), [...p, ...l].length ? liste([...p, ...l], 'kal') : null, f, M.eintrag(M.tagesId(t)) && !M.eintrag(M.tagesId(t)).geloescht ? h('a', { class: 'ganz', href: `#e-${M.tagesId(t)}` }, 'Tagesnotiz dieses Tages') : null);
}
// ---- Themen -----------------------------------------------------------------------------
export function themen() {
  return h('div', { class: 'seite' }, kopf('Themen', neuKnopf('Neue Person', () => M.neu('thema', '', { art: 'Person' })), neuKnopf('Neues Thema', () => M.neu('thema', ''), ''), h('a', { class: 'knopf', href: '#netz' }, 'Wissensnetz')),
    abschnitt('betont', () => {
      const l = [...M.ziele(), ...M.eintraege().filter(e => e.typ === 'recherche')].filter(z => z.titel).slice(0, 300).map(z => [z, M.unverbunden(z).length]).filter((x, i, a) => x[1] && a.findIndex(y => falte(y[0].titel) === falte(x[0].titel)) === i).sort((a, b) => b[1] - a[1]).slice(0, 4), ideen = M.themenIdeen(), off = M.offeneNamen().slice(0, 5);
      if (!l.length && !ideen.length && !off.length) return null;
      return [h('h2', {}, 'Verbindungen entdecken'), l.map(([z]) => h('div', { class: 'fund' }, erwaehnt(z))),
        ideen.map(i => h('div', { class: 'fund' }, h('p', {}, `„${i.name}“ kommt in ${i.n} Einträgen vor und hat noch keine Seite.`), h('div', { class: 'knoepfe' }, knopf('Thema anlegen', () => { const e = M.neu('thema', i.name); M.verbinde(e, M.unverbunden(e)); hinweis('Angelegt und verbunden.', letzterSchritt()); }, 'haupt klein'), knopf('Nicht nötig', async () => { await M.ideeVerwerfen(i.name); document.dispatchEvent(new Event('neuzeichnen')); }, 'klein')))),
        off.length ? h('p', {}, 'Schon verlinkt, aber noch ohne Seite: ', off.map(o => [knopf(o.name, () => dispatchEvent(new CustomEvent('anlegen', { detail: o.name })), 'chip aus'), ' '])) : null];
    }),
    abschnitt('', () => { const alle = M.eintraege().filter(e => e.typ === 'thema').sort((a, b) => a.titel.localeCompare(b.titel, 'de')); if (!alle.length) return leer('Personen, Orte und Themen entstehen beim Schreiben: Setze einen Namen in [[doppelte eckige Klammern]].');
      return [['Person', 'Personen'], ['Ort', 'Orte'], ['Thema', 'Themen']].map(([a, n]) => { const l = alle.filter(e => (e.art || 'Thema') === a); return l.length ? [h('h2', {}, n), liste(l, 'themen', e => ({ grund: neben(e).split(' · ')[1] }))] : null; }); }));
}
// ---- Suche --------------------------------------------------------------------------------
export function suchseite(q, aus, setze) {
  if (!q.trim()) return h('div', { class: 'seite' }, h('h1', {}, 'Suche'), h('p', {}, 'Du kannst fragen, wie du sprichst:'), h('div', { class: 'menue beispiele' }, ['offene Aufgaben diese Woche', 'Recherche letzter Monat', 'überfällig', 'Aufgaben ohne Projekt', ...M.ziele().slice(0, 2).map(z => `Notizen mit ${M.titelVon(z)}`)].map(x => knopf(x, () => setze(x)))));
  const r = suche(q, iso(), aus);
  return h('div', { class: 'seite' }, h('h1', {}, r.treffer.length === 1 ? 'Ein Treffer' : `${r.treffer.length || 'Keine'} Treffer`),
    r.filter.length || aus.size ? h('p', { class: 'verstanden' }, 'Verstanden als: ', r.filter.map(f => h('button', { type: 'button', class: 'chip', title: 'Antippen, um diese Deutung wegzulassen', onclick: () => { aus.add(f.name); setze(q, aus); } }, f.name, icon('zu'))), r.worte.length ? h('span', {}, ` mit „${r.worte.join(' ')}“`) : null) : null,
    r.treffer.length ? h('ul', { class: 'liste' }, r.treffer.slice(0, 60).map(t => zeile(t.e, 'suche', { extra: t.block?.text && h('p', { class: 'stelle' }, ...hebeHervor(ausschnitt(t.block.text, r.worte), r.worte)) }))) : h('div', {}, leer('Nichts gefunden. Weniger Worte helfen oft.'), knopf(`„${q}“ als Gedanken festhalten`, () => { M.neu('gedanke', q); hinweis('Festgehalten.', letzterSchritt()); }, 'haupt')));
}
function ausschnitt(t, w) { const s = t.replace(/\[\[([^\]|]+\|)?|\]\]/g, ''); if (s.length < 220) return s; const i = Math.max(0, s.toLowerCase().indexOf(w[0] || '') - 70); return `${i ? '… ' : ''}${s.slice(i, i + 200)} …`; }


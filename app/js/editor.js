// Block-Editor: Jeder Absatz ist ein eigener Datensatz. Gelesen wird formatiert, geschrieben im Klartext.
import { recs, aendere, setzeFelder, meta, dateiSichern, dateiHolen, vorAbgleich, letzterSchritt, uid } from './speicher.js';
import * as M from './modell.js';
import { h, icon, knopf, formatiere, wachse, waehle, hinweis, kopiere, adresse, ziehbar, dialog } from './ui.js';
import { falte } from './text.js';
import { kurz } from './datum.js';
import { fremdBloecke } from './markdown.js';
import { vorschlagsleiste } from './vorschlag.js';
import { konfliktHinweis } from './konflikt.js';

const ARTEN = [['p', 'Absatz'], ['punkt', 'Stichpunkt'], ['kopf', 'Überschrift'], ['zitat', 'Zitat'], ['code', 'Code']];
const frisch = new Set(), abgelehnt = new Set(); // Vorschläge nur für Absätze, die in dieser Sitzung geschrieben wurden

export function editor(eid, { platz = 'Schreiben …' } = {}) {
  const wurzel = h('div', { class: 'editor' }), zeilen = new Map();
  let akt = null; // { id, feld, uhr, stand }
  wurzel.setAttribute('data-abs', '');

  const text = b => b.art === 'aufgabe' ? M.eintrag(b.ref)?.titel || '' : b.text || '';
  const schreibe = (b, t) => b.art === 'aufgabe' ? b.ref && M.eintrag(b.ref) && M.benenne(b.ref, t) : setzeFelder(b.id, { text: t });
  function sichern() {
    if (!akt) return; clearTimeout(akt.uhr); const b = recs.get(akt.id); if (!b) return;
    const t = akt.feld.value; if (t !== text(b) && t !== akt.stand) { akt.stand = t; frisch.add(b.id); aendere('Text', () => schreibe(b, t)); }
  }
  const ab = vorAbgleich(() => wurzel.isConnected ? sichern() : akt && sichern());
  function beenden() { if (!akt) return; sichern(); const id = akt.id; akt = null; zeilen.delete(id); zeichne(); }

  function zeichne() {
    if (akt && recs.get(akt.id)?.geloescht) akt = null;
    const l = M.bloecke(eid), kn = [];
    for (const b of l) {
      const ref = b.ref ? recs.get(b.ref) : null, alt = zeilen.get(b.id);
      if (akt?.id === b.id) { // Kam vom anderen Gerät ein neuer Stand und hier wurde nichts getippt, übernimmt ihn das Feld.
        if (akt.feld.value === akt.stand && text(b) !== akt.stand) { akt.feld.value = akt.stand = text(b); wachse(akt.feld); }
        kn.push(alt.el); continue;
      }
      if (!alt || alt.b !== b || alt.ref !== ref || alt.nn) zeilen.set(b.id, { b, ref, el: zeile(b), nn: /\[\[|\(\(/.test(text(b)) || frisch.has(b.id) || b.art === 'einbett' });
      kn.push(zeilen.get(b.id).el);
    }
    kn.push(h('button', { type: 'button', class: 'weiter', onclick: () => { const v = M.bloecke(eid).at(-1); v && !['aufgabe', 'einbett', 'datei'].includes(v.art) && !v.text ? start(v.id) : anfuegen(); } }, l.length ? 'Weiterschreiben' : platz));
    if (kn.length !== wurzel.childNodes.length || kn.some((k, i) => wurzel.childNodes[i] !== k)) {
      const f = akt?.feld, p = f && document.activeElement === f ? [f.selectionStart, f.selectionEnd] : null;
      // Nur Abweichendes anfassen: So behält das Feld den Fokus und die Handytastatur bleibt offen.
      const soll = new Set(kn); [...wurzel.childNodes].forEach(k => soll.has(k) || k.remove());
      kn.forEach((k, i) => { if (wurzel.childNodes[i] !== k) { if (f && k.parentNode === wurzel && k.contains(f)) [...wurzel.childNodes].slice(i, [...wurzel.childNodes].indexOf(k)).forEach(x => x.remove()); else wurzel.insertBefore(k, wurzel.childNodes[i] || null); } });
      if (p && document.activeElement !== f) { f.focus(); f.setSelectionRange(...p); }
    }
  }
  function anfuegen(felder = {}, nach) { let id; aendere('Neuer Absatz', () => { id = M.neuerBlock(eid, felder, nach); }); zeichne(); start(id); return id; }

  function zeile(b) {
    const el = h('div', { class: `block ${b.art}`, 'data-b': b.id }); if (b.ein) el.style.setProperty('--ein', b.ein);
    const griff = h('button', { type: 'button', class: 'griff', 'aria-label': 'Absatz verschieben oder Menü öffnen', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); menue(b.id); } } }, icon('griff'));
    ziehbar(griff, el, { ziel: (x, y) => zielBei(x, y, b.id), ab: z => M.verschiebe(b.id, z.e, z.nach), tippen: () => menue(b.id) });
    const inhalt = h('div', { class: 'inhalt' }); el.append(griff);
    if (b.art === 'aufgabe') { const a = M.eintrag(b.ref); el.append(haken(a)); }
    el.append(inhalt);
    if (akt?.id === b.id) inhalt.append(akt.feld); else {
      inhalt.append(...lesen(b));
      if (!['einbett', 'datei'].includes(b.art)) inhalt.addEventListener('click', e => { if (e.target.closest('a, button, input') || String(getSelection()).length) return; start(b.id); });
      if (b.konflikte || b.loeschVorschlag) el.append(konfliktHinweis(b));
      else if (frisch.has(b.id) && !abgelehnt.has(b.id) && ['p', 'punkt'].includes(b.art)) { const v = vorschlagsleiste(b.text, (v, aus) => { abgelehnt.add(b.id); M.wendeAnBlock(b.id, v, aus); hinweis('Verbunden, ohne Doppeleintrag.', letzterSchritt()); }, () => { abgelehnt.add(b.id); zeilen.delete(b.id); zeichne(); }, eid); if (v) el.append(v); }
    }
    return el;
  }
  function lesen(b) {
    if (b.art === 'aufgabe') {
      const a = M.eintrag(b.ref); if (!a || a.geloescht) return [h('span', { class: 'fehlt' }, 'Diese Aufgabe wurde gelöscht.')];
      return [h('span', { class: a.status === 'erledigt' ? 'fertig' : '' }, ...(a.titel ? formatiere(a.titel) : ['Neue Aufgabe'])), h('a', { class: 'neben', href: adresse(a) }, a.faellig ? kurz(a.faellig) : 'Einzelheiten')];
    }
    if (b.art === 'einbett') return einbettung(b);
    if (b.art === 'datei') return [datei(b)];
    const k = b.art === 'code' ? [h('pre', {}, h('code', {}, b.text || ' '))] : formatiere(b.text);
    return k.length ? k : [h('span', { class: 'leer' }, b.art === 'kopf' ? 'Überschrift' : ' ')];
  }
  const LEBENDIG = ['p', 'punkt', 'kopf', 'zitat', 'code', 'aufgabe'];
  function start(id, pos) {
    if (akt?.id === id) return akt.feld.focus();
    if (akt) { sichern(); zeilen.delete(akt.id); akt = null; }
    const b = recs.get(id); if (!b || !LEBENDIG.includes(b.art) || (b.art === 'aufgabe' && !M.eintrag(b.ref))) return zeichne();
    const t = text(b), feld = wachse(h('textarea', { rows: 1, class: 'schreib', 'aria-label': 'Absatz bearbeiten', id: `schreib-${id}`, autocapitalize: 'sentences' })); feld.value = t;
    akt = { id, feld, stand: t, uhr: 0 };
    const vor = h('div', { class: 'vor', hidden: true }); zeilen.delete(id);
    const el = zeile(b); el.classList.add('aktiv'); el.append(vor, leiste(id)); zeilen.set(id, { b, el });
    feld.addEventListener('input', () => { clearTimeout(akt?.uhr); if (kuerzel(id, feld)) return; if (akt) akt.uhr = setTimeout(sichern, 500); vervollstaendige(feld, vor); });
    feld.addEventListener('keydown', e => taste(e, id, feld, vor));
    feld.addEventListener('paste', e => einfuegen(e, id, feld));
    feld.addEventListener('blur', () => setTimeout(() => { if (akt?.feld === feld && document.activeElement !== feld) beenden(); }, 120));
    zeichne(); feld.focus(); const p = pos ?? t.length; feld.setSelectionRange(p, p);
  }
  const art = (id, a) => { const b = recs.get(id); if (a === 'aufgabe') return zuAufgabe(id); aendere('Art geändert', () => { setzeFelder(id, { art: a, text: text(b), ref: undefined }); }); };
  function zuAufgabe(id) { sichern(); aendere('Aufgabe angelegt', () => { const e = M.eintrag(eid), a = M.neu('aufgabe', recs.get(id).text || '', { projekt: e.typ === 'projekt' ? eid : e.projekt, bezug: e.typ === 'thema' ? [eid] : undefined }); setzeFelder(id, { art: 'aufgabe', ref: a.id, text: '' }); }); }
  function wechsle(id, a, pos) { sichern(); akt = null; zeilen.delete(id); art(id, a); start(id, pos); }
  function kuerzel(id, f) {
    if (recs.get(id).art !== 'p') return false;
    const m = /^(?:([-*•]) |(#{1,3}) |(>) |(\[ ?\]|\[x\]) |(```))/.exec(f.value); if (!m || f.selectionStart !== m[0].length) return false;
    f.value = f.value.slice(m[0].length); wechsle(id, m[1] ? 'punkt' : m[2] ? 'kopf' : m[3] ? 'zitat' : m[4] ? 'aufgabe' : 'code', 0); return true;
  }
  function taste(e, id, f, vor) {
    if (e.isComposing) return;
    const b = recs.get(id), a = f.selectionStart, z = f.selectionEnd, l = M.bloecke(eid), i = l.findIndex(x => x.id === id);
    if (!vor.hidden && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
      const k = [...vor.children], j = k.findIndex(x => x.classList.contains('an')); e.preventDefault();
      if (e.key === 'Escape') vor.hidden = true; else if (e.key[0] === 'A') { k[j]?.classList.remove('an'); k[(j + (e.key === 'ArrowDown' ? 1 : -1) + k.length) % k.length].classList.add('an'); } else k[Math.max(j, 0)]?.click(); return;
    }
    if (e.altKey && /Arrow(Up|Down)/.test(e.key)) { e.preventDefault(); return schub(id, e.key === 'ArrowUp' ? -1 : 1); }
    if (e.key === 'Tab') { e.preventDefault(); return ruecke(id, e.shiftKey ? -1 : 1); }
    if (e.key === 'Escape') { f.blur(); return beenden(); }
    if (e.key === 'Enter' && !e.shiftKey && b.art !== 'code') {
      e.preventDefault(); const rest = f.value.slice(z);
      if (['punkt', 'aufgabe'].includes(b.art) && !f.value.trim()) { if (b.ein) return ruecke(id, -1); return wechsle(id, 'p'); }
      f.value = f.value.slice(0, a); let n;
      aendere('Neuer Absatz', () => {
        sichern(); n = M.neuerBlock(eid, { art: b.art === 'punkt' ? 'punkt' : 'p', ein: b.ein, text: rest.replace(/^ /, '') }, id);
        if (b.art === 'aufgabe') setzeFelder(n, { art: 'aufgabe', ref: M.neu('aufgabe', rest.trim(), { projekt: M.eintrag(b.ref)?.projekt }).id, text: '' });
      });
      return start(n, 0);
    }
    if (e.key === 'Backspace' && a === 0 && z === 0) {
      if (b.ein) { e.preventDefault(); return ruecke(id, -1); }
      if (b.art !== 'p' && !(b.art === 'aufgabe' && f.value)) { e.preventDefault(); return b.art === 'aufgabe' ? weg(id, l[i - 1]) : wechsle(id, 'p', 0); }
      const v = l[i - 1]; if (!v || b.art !== 'p') return; e.preventDefault();
      if (!LEBENDIG.includes(v.art) || v.art === 'aufgabe') { if (!f.value) weg(id, v); return; }
      const p = (v.text || '').length, t = f.value; akt = null; aendere('Absätze verbunden', () => { setzeFelder(v.id, { text: (v.text || '') + t }); setzeFelder(id, { geloescht: Date.now() }); }); return start(v.id, p);
    }
    if (e.key === 'ArrowUp' && a === z && !f.value.slice(0, a).includes('\n') && l[i - 1]) { e.preventDefault(); start(l[i - 1].id); }
    if (e.key === 'ArrowDown' && a === z && !f.value.slice(a).includes('\n') && l[i + 1]) { e.preventDefault(); start(l[i + 1].id); }
  }
  function weg(id, dann) {
    akt = null; const b = recs.get(id), a = b.art === 'aufgabe' && M.eintrag(b.ref);
    aendere('Absatz gelöscht', () => { setzeFelder(id, { geloescht: Date.now() }); if (a && !a.titel) setzeFelder(a.id, { geloescht: Date.now() }); });
    const s = letzterSchritt(); if (b.text || a?.titel) hinweis(a?.titel ? 'Zeile entfernt. Die Aufgabe selbst bleibt unter Aufgaben.' : 'Absatz gelöscht.', s);
    dann ? start(dann.id) : zeichne();
  }
  function schub(id, r) { sichern(); const l = M.bloecke(eid), i = l.findIndex(x => x.id === id), j = i + r; if (j < 0 || j >= l.length) return; M.verschiebe(id, eid, r < 0 ? l[j - 1]?.id ?? null : l[j].id); zeichne(); akt?.feld.focus(); }
  function ruecke(id, r) { sichern(); const b = recs.get(id), n = Math.min(4, Math.max(0, (b.ein || 0) + r)); setzeFelder(id, { ein: n || undefined }); zeilen.get(id)?.el.style.setProperty('--ein', n); zeichne(); }

  function leiste(id) {
    const f = () => akt.feld, ein = (v, n = '') => { const x = f(), a = x.selectionStart, z = x.selectionEnd, s = x.value.slice(a, z); x.setRangeText(v + s + n, a, z, 'end'); if (!s && n) x.setSelectionRange(a + v.length, a + v.length); x.dispatchEvent(new Event('input')); x.focus(); };
    const k = (t, g, name) => h('button', { type: 'button', 'aria-label': name, title: name, onpointerdown: e => e.preventDefault(), onclick: g }, t);
    return h('div', { class: 'leiste' }, k('Verlinken', () => ein('[['), 'Person, Projekt oder Thema verlinken'), recs.get(id).art !== 'aufgabe' && k('Aufgabe', () => wechsle(id, 'aufgabe'), 'In Aufgabe umwandeln'),
      k('•', () => wechsle(id, recs.get(id).art === 'punkt' ? 'p' : 'punkt'), 'Stichpunkt'), k('B', () => ein('**', '**'), 'Fett'), k('→', () => ruecke(id, 1), 'Einrücken'), k('←', () => ruecke(id, -1), 'Ausrücken'), k('↑', () => schub(id, -1), 'Nach oben'), k('↓', () => schub(id, 1), 'Nach unten'), k('Mehr', () => { sichern(); menue(id); }, 'Weitere Möglichkeiten'));
  }
  // ---- Auswahlhilfe für [[, # und / ----
  function vervollstaendige(f, vor) {
    const v = f.value.slice(0, f.selectionStart); let m, l = [];
    const setze = (n, t) => { f.setRangeText(t, f.selectionStart - n, f.selectionStart, 'end'); vor.hidden = true; f.dispatchEvent(new Event('input')); f.focus(); };
    if ((m = /\[\[([^\[\]\n]*)$/.exec(v))) {
      const q = m[1], fq = falte(q), nach = f.value.slice(f.selectionStart).startsWith(']]') ? '' : ']]';
      l = M.eintraege().filter(e => e.titel && e.id !== eid && M.namenVon(e).some(n => falte(n).includes(fq))).sort((a, b) => rang(a, fq) - rang(b, fq) || b.mod - a.mod).slice(0, 6).map(e => [M.titelVon(e), M.typName(e), () => setze(q.length, M.titelVon(e) + nach)]);
      if (q.trim() && !M.finde(q)) for (const [n, t, x] of [['Person', 'thema', { art: 'Person' }], ['Thema', 'thema', { art: 'Thema' }], ['Projekt', 'projekt', {}]]) l.push([q.trim(), `neu als ${n}`, () => { M.neu(t, q, x); setze(q.length, q.trim() + nach); }]);
    } else if ((m = /(?:^|\s)#([\p{L}\d_/-]*)$/u.exec(v))) l = M.alleTags().filter(([t]) => falte(t).startsWith(falte(m[1])) && t !== m[1]).slice(0, 6).map(([t, n]) => [`#${t}`, `${n}-mal`, () => setze(m[1].length, `${t} `)]);
    else if ((m = /^\/(\p{L}*)$/u.exec(v))) l = [...ARTEN, ['aufgabe', 'Aufgabe'], ['datei', 'Bild oder Datei'], ['vorlage', 'Vorlage']].filter(([, n]) => falte(n).startsWith(falte(m[1]))).map(([a, n]) => [n, 'einfügen', () => { const id = akt.id; f.value = f.value.slice(v.length); if (a === 'datei') { sichern(); return dateiWahl(id); } if (a === 'vorlage') { sichern(); return vorlageWahl(eid); } wechsle(id, a, 0); }]);
    vor.replaceChildren(...l.map(([n, neben, g], i) => h('button', { type: 'button', class: i ? '' : 'an', onpointerdown: e => e.preventDefault(), onclick: g }, h('b', {}, n), h('small', {}, neben)))); vor.hidden = !l.length;
  }
  const rang = (e, q) => (falte(e.titel).startsWith(q) ? 0 : 4) + ({ projekt: 0, thema: 0, recherche: 1 }[e.typ] ?? 2);

  function einfuegen(e, id, f) {
    const d = [...(e.clipboardData?.files || [])]; if (d.length) { e.preventDefault(); return dateienDazu(d, id); }
    const t = e.clipboardData?.getData('text/plain') || ''; if (!t.trim().includes('\n') || recs.get(id).art === 'code') return;
    e.preventDefault(); const l = fremdBloecke(t); let n = id;
    aendere('Eingefügt', () => { sichern(); for (const { neu, ...b } of l) { const nach = n; n = M.neuerBlock(eid, { ...b, text: b.text || '' }, nach); if (neu) aufgabeAn(n, neu); } if (!f.value.trim() && recs.get(id).art === 'p') setzeFelder(id, { geloescht: Date.now() }); });
    akt = null; zeichne(); start(n);
  }
  const aufgabeAn = (bid, x) => setzeFelder(bid, { ref: M.neu('aufgabe', x.titel, { faellig: x.faellig, status: x.fertig ? 'erledigt' : 'offen', erledigtAm: x.fertig ? Date.now() : undefined }).id, text: '' });
  function dateiWahl(nach) { const i = h('input', { type: 'file', multiple: true, onchange: () => dateienDazu([...i.files], nach) }); i.click(); }
  async function dateienDazu(liste, nach) {
    for (const d of liste) {
      if (d.size > 25e6) { hinweis(`„${d.name}“ ist größer als 25 MB und wurde nicht übernommen.`); continue; }
      const id = uid();
      try { await dateiSichern({ id, daten: await d.arrayBuffer(), name: d.name, typ: d.type }); } catch { hinweis('Die Datei passt nicht mehr in den Speicher dieses Geräts.'); return; }
      aendere('Datei eingefügt', () => { nach = M.neuerBlock(eid, { art: 'datei', text: '', datei: { id, name: d.name || 'Bild.png', typ: d.type, groesse: d.size, geraet: meta.geraet.name } }, nach); });
    }
  }
  async function menue(id) {
    sichern(); const b = recs.get(id), a = b.art === 'aufgabe', starr = ['einbett', 'datei'].includes(b.art);
    dialog('Absatz', zu => { const k = (t, g, c) => knopf(t, () => { zu(); g(); }, c); return h('div', { class: 'menue' },
      !starr && !a && ARTEN.filter(([x]) => x !== b.art).map(([x, n]) => k(`Als ${n}`, () => art(id, x))), !starr && !a && k('Als Aufgabe', () => zuAufgabe(id)),
      a && M.eintrag(b.ref) && k('Zur Aufgabe', () => { location.hash = adresse({ id: b.ref }); }),
      k('Nach oben', () => schub(id, -1)), k('Nach unten', () => schub(id, 1)), k('Bild oder Datei darunter', () => dateiWahl(id)),
      !starr && !a && k('Anderswo einbetten', () => woanders(id, false)), k('In anderen Eintrag verschieben', () => woanders(id, true)), !starr && !a && k('Verweis kopieren', () => kopiere(`((${id}))`, 'Verweis kopiert. In einem anderen Eintrag einfügen')),
      k('Löschen', () => weg(id), 'gefahr')); });
  }
  async function woanders(id, verschieben) {
    const z = await waehle(verschieben ? 'Wohin verschieben?' : 'Wo einbetten?', q => M.nachMod(M.eintraege().filter(e => e.id !== eid && falte(M.titelVon(e)).includes(falte(q)))).map(e => ({ name: M.titelVon(e) + (e.tagesnotiz ? ` ${e.datum}` : ''), neben: M.typName(e), wert: e.id })));
    if (!z) return; if (verschieben) M.verschiebe(id, z); else aendere('Eingebettet', () => M.neuerBlock(z, { art: 'einbett', ref: id, text: '' }));
    hinweis(verschieben ? 'Verschoben.' : 'Eingebettet. Änderungen am Absatz erscheinen dort von selbst.', letzterSchritt());
  }
  wurzel._neu = zeichne; wurzel._ende = () => { beenden(); ab(); }; wurzel._start = () => { const l = M.bloecke(eid); l.length ? start(l.at(-1).id) : anfuegen(); };
  wurzel.dataset.e = eid; wurzel._datei = dateienDazu;
  wurzel.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  wurzel.addEventListener('drop', e => { if (e.dataTransfer?.files.length) { e.preventDefault(); dateienDazu([...e.dataTransfer.files], e.target.closest?.('.block')?.dataset.b); } });
  zeichne(); return wurzel;
}
function zielBei(x, y, id) {
  const ed = document.elementFromPoint(x, y)?.closest?.('.editor'); if (!ed) return null;
  const l = [...ed.querySelectorAll(':scope > .block')].filter(b => b.dataset.b !== id && !b.classList.contains('geist')); let nach = null, anker = l[0];
  for (const b of l) { const r = b.getBoundingClientRect(); if (y > r.top + r.height / 2) { nach = b.dataset.b; anker = b; } }
  return { e: ed.dataset.e, nach, an: () => anker?.classList.add(nach ? 'drunter' : 'drueber'), weg: () => anker?.classList.remove('drunter', 'drueber') };
}
export function haken(a) {
  return h('input', { type: 'checkbox', class: 'haken', checked: a?.status === 'erledigt', disabled: !a || a.geloescht, 'aria-label': a ? `${M.titelVon(a)} erledigt` : 'Aufgabe', onclick: e => e.stopPropagation(), onchange: e => {
    M.setzeStatus(a.id, e.target.checked ? 'erledigt' : 'offen'); const n = M.eintrag(a.id); e.target.checked = n.status === 'erledigt';
    if (a.status !== 'erledigt') hinweis(a.wdh ? `Erledigt. Nächstes Mal am ${n.faellig.split('-').reverse().join('.')}.` : 'Erledigt.', letzterSchritt());
  } });
}
function einbettung(b) {
  const q = recs.get(b.ref), e = q && M.eintrag(q.e);
  if (!q || q.geloescht || !e || e.geloescht) return [h('span', { class: 'fehlt' }, 'Der eingebettete Absatz existiert nicht mehr.')];
  return [h('div', { class: 'einbettung' }, h('div', {}, ...formatiere(q.text)), h('a', { class: 'neben', href: adresse(e) }, `aus ${M.titelVon(e)}${e.tagesnotiz ? ` vom ${e.datum.split('-').reverse().join('.')}` : ''}`))];
}
const gr = n => n > 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
function datei(b) {
  const d = b.datei, k = h('figure', { class: 'datei' }, h('figcaption', {}, `${d.name}, ${gr(d.groesse)}`));
  dateiHolen(d.id).then(x => {
    if (!x) return k.append(h('small', { class: 'fern' }, `Liegt nur auf dem Gerät „${d.geraet}“. Anhänge werden nicht abgeglichen.`));
    // Nur unbedenkliche Bildarten direkt anzeigen; SVG und HTML könnten Skripte enthalten.
    const bild = /^image\/(png|jpe?g|gif|webp|avif|heic)$/.test(d.typ), u = URL.createObjectURL(new Blob([x.daten], { type: bild || d.typ === 'application/pdf' ? d.typ : 'application/octet-stream' }));
    if (bild) k.prepend(h('img', { src: u, alt: d.name })); else k.append(h('a', { href: u, download: d.name }, 'Speichern'));
    k.append(h('small', { class: 'fern' }, 'Nur auf diesem Gerät'));
  });
  return k;
}
export async function vorlageWahl(eid) {
  const v = await waehle('Vorlage einsetzen', q => [...M.vorlagen().map(e => ({ name: M.titelVon(e), neben: 'eigene Vorlage', wert: e })), ...M.VORLAGEN.map(x => ({ name: x.titel, wert: x }))].filter(o => falte(o.name).includes(falte(q))));
  if (v) { M.vorlageEinsetzen(v, eid); hinweis('Vorlage eingesetzt.', letzterSchritt()); }
}

// Das Informationsmodell: Eine Notiz, viele Rollen. Alles Ableitbare wird hier berechnet und nirgends gespeichert.
import { recs, kinderVon, aendere, setzeFelder, uid, fassung, meta, merke } from './speicher.js';
import { iso, plus, abstand, naechste } from './datum.js';
import { falte, schl, linksIn, tagsIn, schlicht, erwaehnungen, verlinke, begriffe } from './text.js';

export const TYPEN = { gedanke: 'Gedanke', aufgabe: 'Aufgabe', projekt: 'Projekt', recherche: 'Recherche', thema: 'Person oder Thema' };
export const STATUS = { offen: 'Offen', arbeit: 'In Arbeit', wartet: 'Wartet', erledigt: 'Erledigt' };
export const PSTATUS = { aktiv: 'Aktiv', pausiert: 'Pausiert', fertig: 'Abgeschlossen' };
export const typName = e => e.typ === 'thema' ? (e.art || 'Thema') : e.tagesnotiz ? 'Tagesnotiz' : TYPEN[e.typ];

/** Merkt sich ein Ergebnis, bis sich irgendein Datensatz ändert. */
const einmal = f => { let v = -1, w; return () => { if (v !== fassung()) { w = f(); v = fassung(); } return w; }; };
const jeRec = f => { const m = new WeakMap(); return r => { if (!m.has(r)) m.set(r, f(r)); return m.get(r); }; };

export const eintraege = einmal(() => [...recs.values()].filter(r => r.k === 'e' && !r.geloescht && !r.leer && !r.vorlage));
export const vorlagen = einmal(() => [...recs.values()].filter(r => r.k === 'e' && !r.geloescht && r.vorlage));
export const eintrag = id => { const r = recs.get(id); return r?.k === 'e' && !r.leer ? r : null; };
export const bloecke = id => kinderVon(id).filter(b => b && !b.geloescht).sort((a, b) => a.ord - b.ord || (a.id < b.id ? -1 : 1));
export const nachMod = l => [...l].sort((a, b) => zuletzt(b) - zuletzt(a));
export const zuletzt = e => bloecke(e.id).reduce((m, b) => Math.max(m, b.mod), e.mod);
export const titelVon = e => schlicht(e?.titel) || (e?.tagesnotiz ? 'Tagesnotiz' : 'Ohne Titel');

const recLinks = jeRec(r => linksIn(r.k === 'e' ? r.titel : r.text).map(schl));
const recTags = jeRec(r => [...new Set([...(r.tags || []), ...tagsIn(r.k === 'e' ? r.titel : r.text)])]);
export const tagsVon = e => [...new Set([recTags(e), ...bloecke(e.id).map(recTags)].flat())];
export const recFalte = jeRec(r => falte(schlicht(r.k === 'e' ? [r.titel, r.ziel, r.quelle, ...(r.alias || [])].filter(Boolean).join(' ') : r.text)));
const recBegriffe = jeRec(r => begriffe(r.k === 'e' ? r.titel : r.text));

const RANG = { projekt: 0, thema: 1, recherche: 2, aufgabe: 3, gedanke: 4 };
const namen = einmal(() => {
  const m = new Map();
  for (const e of [...eintraege()].sort((a, b) => RANG[b.typ] - RANG[a.typ] || b.erstellt - a.erstellt)) {
    for (const a of e.alias || []) m.set(schl(a), e);
  }
  for (const e of [...eintraege()].sort((a, b) => RANG[b.typ] - RANG[a.typ] || b.erstellt - a.erstellt)) if (e.titel) m.set(schl(schlicht(e.titel)), e);
  return m;
});
export const finde = name => namen().get(schl(name)) || null;
export const namenVon = e => [e.titel, ...(e.alias || [])].filter(Boolean);
export const ziele = einmal(() => eintraege().filter(e => (e.typ === 'projekt' && e.status !== 'fertig') || e.typ === 'thema'));
export const alleTags = einmal(() => {
  const z = new Map(); for (const e of eintraege()) for (const t of tagsVon(e)) z.set(t, (z.get(t) || 0) + 1);
  return [...z].sort((a, b) => b[1] - a[1]);
});
const lebend = b => { const e = eintrag(b.e); return e && !e.geloescht && !e.vorlage ? e : null; };

// ---- Rückverweise: immer berechnet ------------------------------------------
const verweise = einmal(() => {
  const m = new Map(), dazu = (z, x) => { if (!z || z === x.e.id) return; if (!m.has(z)) m.set(z, []); m.get(z).push(x); };
  for (const e of eintraege()) {
    if (e.projekt) dazu(e.projekt, { e, grund: 'projekt' });
    for (const z of e.bezug || []) dazu(z, { e, grund: 'bezug' });
    for (const l of recLinks(e)) dazu(namen().get(l)?.id, { e, grund: 'titel' });
  }
  for (const b of recs.values()) if (b.k === 'b' && !b.geloescht && !b.leer) {
    const e = lebend(b); if (!e) continue;
    for (const l of recLinks(b)) dazu(namen().get(l)?.id, { e, b, grund: 'text' });
    if (b.art === 'aufgabe' && b.ref) dazu(b.ref, { e, b, grund: 'zeile' });
    if (b.art === 'einbett' && b.ref) dazu(recs.get(b.ref)?.e, { e, b, grund: 'einbettung' });
  }
  return m;
});
/** Alle Stellen, die auf einen Eintrag zeigen, je Eintrag gebündelt. */
export function rueckverweise(id) {
  const g = new Map();
  for (const x of verweise().get(id) || []) { if (!g.has(x.e.id)) g.set(x.e.id, { e: x.e, stellen: [] }); g.get(x.e.id).stellen.push(x); }
  return [...g.values()].sort((a, b) => zuletzt(b.e) - zuletzt(a.e));
}
export const verbundenMit = (e, id) => (verweise().get(id) || []).some(x => x.e.id === e.id);
export function nachbarn(id) {
  const s = new Set((verweise().get(id) || []).map(x => x.e.id));
  for (const [z, l] of verweise()) if (l.some(x => x.e.id === id)) s.add(z);
  return s;
}
export const offeneNamen = einmal(() => {
  const m = new Map();
  const nimm = (r, e) => { for (const n of linksIn(r.k === 'e' ? r.titel : r.text)) if (!finde(n)) { const k = schl(n); if (!m.has(k)) m.set(k, { name: n, e: new Set() }); m.get(k).e.add(e.id); } };
  for (const e of eintraege()) { nimm(e, e); bloecke(e.id).forEach(b => nimm(b, e)); }
  return [...m.values()].sort((a, b) => b.e.size - a.e.size);
});
/** Nennungen eines Namens in Texten, die noch keine Verbindung haben. Wirkt auch rückwärts auf alte Einträge. */
export function unverbunden(z) {
  const n = namenVon(z), f = n.map(falte).filter(x => x.length > 2), aus = new Set(z.ignor || []), l = [];
  if (!f.length) return l;
  const pruefe = (r, e) => {
    const t = r.k === 'e' ? r.titel : r.text;
    if (!t || e.id === z.id || aus.has(r.id) || !f.some(x => recFalte(r).includes(x)) || recLinks(r).some(x => n.some(y => schl(y) === x))) return;
    if (r.k === 'e' && (r.projekt === z.id || r.bezug?.includes(z.id))) return;
    if (erwaehnungen(t, n).length) l.push({ e, r });
  };
  for (const e of eintraege()) if (e.typ !== 'projekt' && e.typ !== 'thema') pruefe(e, e);
  for (const b of recs.values()) if (b.k === 'b' && !b.geloescht && !b.leer && !['aufgabe', 'einbett', 'code', 'datei'].includes(b.art)) { const e = lebend(b); if (e) pruefe(b, e); }
  return l;
}
export function verbinde(z, liste) {
  aendere('Verbindung', () => { for (const { r } of liste) {
    const feld = r.k === 'e' ? 'titel' : 'text';
    setzeFelder(r.id, { [feld]: verlinke(recs.get(r.id)[feld], namenVon(z), z.titel) });
  } });
}
export const nichtVerbinden = (z, liste) => aendere('Hinweis verworfen', () => setzeFelder(z.id, { ignor: [...(z.ignor || []), ...liste.map(x => x.r.id)] }));

// ---- Ähnliche Einträge: Wortgewichte, rechnet nur auf dem Gerät ----------------
const wortIndex = einmal(() => {
  const df = new Map(), v = new Map();
  for (const e of eintraege()) {
    const m = new Map();
    for (const w of recBegriffe(e)) m.set(w, (m.get(w) || 0) + 2);
    for (const b of bloecke(e.id)) for (const w of recBegriffe(b)) m.set(w, (m.get(w) || 0) + 1);
    if (m.size) v.set(e.id, m); for (const w of m.keys()) df.set(w, (df.get(w) || 0) + 1);
  }
  const n = Math.max(v.size, 2);
  for (const m of v.values()) {
    let q = 0; for (const [w, h] of m) { const g = (1 + Math.log(h)) * Math.log(1 + n / df.get(w)); m.set(w, g); q += g * g; }
    q = Math.sqrt(q); for (const [w, g] of m) m.set(w, g / q);
  }
  return v;
});
export function aehnliche(id, max = 4) {
  const v = wortIndex(), a = v.get(id); if (!a) return [];
  const schon = nachbarn(id), l = [];
  for (const [x, b] of v) {
    if (x === id || schon.has(x)) continue;
    let s = 0; const w = []; for (const [k, g] of a) if (b.has(k)) { s += g * b.get(k); w.push([k, g * b.get(k)]); }
    if (w.length >= 2 && s > .12) l.push({ e: eintrag(x), s, worte: w.sort((p, q) => q[1] - p[1]).slice(0, 3).map(p => ganzesWort(p[0], x)) });
  }
  return l.sort((p, q) => q.s - p.s).slice(0, max);
}
function ganzesWort(st, id) {
  const t = schlicht([eintrag(id).titel, ...bloecke(id).map(b => b.text)].join(' '));
  return t.split(/[^\p{L}\d]+/u).find(w => begriffe(w)[0] === st) || st;
}
/** Häufige Namen ohne eigene Seite: „Kapstadt kommt in 4 Einträgen vor“. */
export const themenIdeen = einmal(() => {
  const aus = new Set([...(meta.themenAus || []), ...ziele().flatMap(namenVon).flatMap(n => n.split(/\s+/))]), z = new Map();
  for (const e of eintraege()) {
    const t = schlicht([e.titel, ...bloecke(e.id).map(b => b.text)].filter(Boolean).join('\n'));
    // Nur Großgeschriebenes mitten im Satz; ohne Endung, die auf ein gewöhnliches Hauptwort hindeutet.
    for (const w of new Set([...t.matchAll(/(?<=\p{Ll},? )(\p{Lu}[\p{L}]{4,})(?![\p{L}])/gu)].map(m => m[1])))
      if (!/(ung|heit|keit|schaft|tion|ungen|tag|woche|zeit|nis|ment|tät)$/i.test(w)) (z.get(w) || z.set(w, new Set()).get(w)).add(e.id);
  }
  return [...z].filter(([w, s]) => s.size >= 4 && !finde(w) && !aus.has(w)).sort((a, b) => b[1].size - a[1].size).slice(0, 3).map(([name, s]) => ({ name, n: s.size }));
});
export const ideeVerwerfen = n => merke('themenAus', [...(meta.themenAus || []), n]);

// ---- Anlegen und ändern -----------------------------------------------------
export function neu(typ, titel, felder = {}) {
  const id = felder.id || uid();
  aendere(`${TYPEN[typ]} angelegt`, () => setzeFelder(id, { k: 'e', typ, titel: titel.trim(), erstellt: Date.now(), datum: iso(),
    ...(typ === 'aufgabe' ? { status: 'offen' } : typ === 'projekt' ? { status: 'aktiv' } : typ === 'thema' ? { art: 'Thema' } : {}), ...felder }));
  return eintrag(id);
}
export function neuerBlock(e, felder = {}, nach) {
  const l = bloecke(e), i = nach === undefined ? l.length - 1 : nach === null ? -1 : l.findIndex(b => b.id === nach);
  const id = uid();
  setzeFelder(id, { k: 'b', e, art: 'p', text: '', ord: zwischen(l, i), ...felder });
  return id;
}
/** Platz direkt nach Stelle i; wird es zwischen zwei Blöcken zu eng, wird neu durchgezählt. */
function zwischen(l, i) {
  const a = l[i]?.ord, b = l[i + 1]?.ord;
  if (a == null && b == null) return 1000;
  if (a == null) return b - 1000;
  if (b == null) return a + 1000;
  if (b - a > 1e-6) return (a + b) / 2;
  l.forEach((x, n) => setzeFelder(x.id, { ord: (n + 1) * 1000 }));
  return (i + 1) * 1000 + 500;
}
export function verschiebe(id, ziel, nach) {
  aendere('Verschoben', () => {
    const l = bloecke(ziel).filter(b => b.id !== id);
    setzeFelder(id, { e: ziel, ord: zwischen(l, nach === null ? -1 : nach === undefined ? l.length - 1 : l.findIndex(b => b.id === nach)) });
  });
}
export const tagesId = d => `tag-${d}`;
export function tagesnotiz(d = iso()) {
  const e = eintrag(tagesId(d));
  if (e && !e.geloescht) return e;
  // Feste Kennung je Tag: Zwei Geräte, die am selben Tag offline beginnen, landen in derselben Tagesnotiz.
  aendere('Tagesnotiz', () => setzeFelder(tagesId(d), { k: 'e', typ: 'gedanke', titel: '', tagesnotiz: true, datum: d, erstellt: Date.now(), geloescht: undefined }), { rueck: false });
  return eintrag(tagesId(d));
}
export function setzeStatus(id, status) {
  const e = eintrag(id);
  aendere(status === 'erledigt' ? 'Aufgabe erledigt' : 'Status geändert', () => {
    if (status === 'erledigt' && e.wdh && e.faellig)
      return setzeFelder(id, { status: 'offen', faellig: naechste(e.faellig, e.wdh), log: [...(e.log || []), Date.now()].slice(-60) });
    setzeFelder(id, { status, erledigtAm: status === 'erledigt' ? Date.now() : undefined });
  });
}
export function benenne(id, titel) {
  const e = eintrag(id), alt = e.titel;
  titel = titel.replace(/\s*\n\s*/g, ' ').trim();
  if (titel === alt) return;
  const f = { titel };
  // Alte Verlinkungen bleiben gültig: Der bisherige Name wird zum Zweitnamen, sofern jemand auf ihn zeigt.
  if (alt && titel && (verweise().get(id) || []).some(x => x.grund === 'text' || x.grund === 'titel') && !(e.alias || []).some(a => schl(a) === schl(alt)))
    f.alias = [...(e.alias || []).filter(a => schl(a) !== schl(titel)), alt];
  aendere('Titel geändert', () => setzeFelder(id, f));
}
export function wechsleTyp(id, typ) {
  const e = eintrag(id);
  aendere('Art geändert', () => setzeFelder(id, { typ, status: typ === 'aufgabe' ? 'offen' : typ === 'projekt' ? 'aktiv' : undefined,
    art: typ === 'thema' ? e.art || 'Thema' : undefined, erledigtAm: undefined }));
}
export const loesche = id => aendere(`${typName(eintrag(id))} gelöscht`, () => setzeFelder(id, { geloescht: Date.now(), loeschVorschlag: undefined }));
export const papierkorb = () => [...recs.values()].filter(r => r.k === 'e' && r.geloescht && !r.leer).sort((a, b) => b.geloescht - a.geloescht);

/** Setzt einen Vorschlag auf einen vorhandenen Eintrag um. */
export function wendeAn(id, v, aus = new Set()) {
  aendere('Vorschlag übernommen', () => {
    const e = eintrag(id), f = { vAus: true };
    let titel = e.titel;
    if (v.projektNeu && !aus.has('projektNeu')) Object.assign(f, { typ: 'projekt', status: 'aktiv' }), titel = v.projektNeu;
    const bezug = new Set(e.bezug || []);
    if (v.aufgabe && !aus.has('aufgabe')) {
      const a = v.aufgabe;
      if (!a.ganz) neuerBlock(id, { text: e.titel }, null);   // Der ganze Satz bleibt als Text in der Aufgabe erhalten.
      Object.assign(f, { typ: 'aufgabe', status: 'offen', faellig: a.faellig, zeit: a.zeit, wdh: a.wdh }); titel = a.titel;
    }
    for (const z of v.bekannt) if (!aus.has(z.id)) {
      if (z.typ === 'projekt' && !f.projekt && !e.projekt) f.projekt = z.id;
      else if (erwaehnungen(titel, namenVon(z)).length) titel = verlinke(titel, namenVon(z), z.titel);
      else bezug.add(z.id);
    }
    if (v.personNeu && !aus.has('personNeu')) {
      const p = finde(v.personNeu) || neu('thema', v.personNeu, { art: 'Person' });
      if (erwaehnungen(titel, [v.personNeu]).length) titel = verlinke(titel, [v.personNeu], p.titel); else bezug.add(p.id);
    }
    if (bezug.size) f.bezug = [...bezug];
    setzeFelder(id, { ...f, titel });
  });
}
/** Setzt einen Vorschlag an einem Absatz um: Die Aufgabe entsteht einmal, der Absatz zeigt auf sie. */
export function wendeAnBlock(bid, v, aus = new Set()) {
  aendere('Vorschlag übernommen', () => {
    const b = recs.get(bid); let text = b.text;
    const bezug = [], projekt = v.bekannt.find(z => z.typ === 'projekt' && !aus.has(z.id));
    for (const z of v.bekannt) if (!aus.has(z.id)) { text = verlinke(text, namenVon(z), z.titel); if (z !== projekt) bezug.push(z.id); }
    if (v.personNeu && !aus.has('personNeu')) { const p = finde(v.personNeu) || neu('thema', v.personNeu, { art: 'Person' }); text = verlinke(text, [v.personNeu], p.titel); bezug.push(p.id); }
    // Schon vorhandene Verlinkungen des Absatzes gelten auch für die Aufgabe daraus.
    for (const n of linksIn(text)) { const z = finde(n); if (z?.typ === 'thema' && !bezug.includes(z.id)) bezug.push(z.id); }
    const pj = projekt || linksIn(text).map(finde).find(z => z?.typ === 'projekt');
    if (v.aufgabe && !aus.has('aufgabe')) {
      const { titel, faellig, zeit, wdh, ganz } = v.aufgabe;
      const a = neu('aufgabe', titel, { faellig, zeit, wdh, projekt: pj?.id, bezug: bezug.length ? bezug : undefined });
      if (ganz) return setzeFelder(bid, { art: 'aufgabe', ref: a.id, text: '' });
      neuerBlock(b.e, { art: 'aufgabe', ref: a.id }, bid);
    }
    setzeFelder(bid, { text });
  });
}
export function vorlageEinsetzen(quelle, ziel) {
  const l = quelle.bloecke || bloecke(quelle.id), h = iso();
  aendere('Vorlage eingesetzt', () => { for (const b of l) neuerBlock(ziel, { art: b.art, ein: b.ein, text: (b.text || '').replace(/\{\{datum\}\}/gi, h.split('-').reverse().join('.')) }); });
}
export const VORLAGEN = [
  { titel: 'Besprechung', typ: 'gedanke', bloecke: [['kopf', 'Teilnehmende'], ['punkt', ''], ['kopf', 'Worum es ging'], ['p', ''], ['kopf', 'Beschlossen'], ['punkt', ''], ['kopf', 'Offen geblieben'], ['punkt', '']] },
  { titel: 'Projektstart', typ: 'projekt', bloecke: [['kopf', 'Woran erkenne ich, dass es fertig ist?'], ['p', ''], ['kopf', 'Erster kleiner Schritt'], ['p', ''], ['kopf', 'Was kann schiefgehen?'], ['punkt', '']] },
  { titel: 'Recherche', typ: 'recherche', bloecke: [['kopf', 'Frage'], ['p', ''], ['kopf', 'Belegt'], ['punkt', ''], ['kopf', 'Nur behauptet'], ['punkt', ''], ['kopf', 'Mein Schluss daraus'], ['p', '']] },
  { titel: 'Entscheidung', typ: 'gedanke', bloecke: [['kopf', 'Was entscheide ich?'], ['p', ''], ['kopf', 'Was spricht dagegen?'], ['punkt', ''], ['kopf', 'Was müsste stimmen, damit es richtig ist?'], ['punkt', ''], ['kopf', 'Entschieden am {{datum}}, überprüfen am'], ['p', '']] },
  { titel: 'Wochenrückblick', typ: 'gedanke', bloecke: [['kopf', 'Was ist gelungen?'], ['punkt', ''], ['kopf', 'Was blieb liegen, und warum?'], ['punkt', ''], ['kopf', 'Nächste Woche zuerst'], ['punkt', '']] },
].map(v => ({ ...v, bloecke: v.bloecke.map(([art, text]) => ({ art, text })) }));

// ---- Sichten ------------------------------------------------------------------
export const aufgaben = einmal(() => eintraege().filter(e => e.typ === 'aufgabe'));
export const offen = einmal(() => aufgaben().filter(a => a.status !== 'erledigt').sort((a, b) => (a.faellig || '9999').localeCompare(b.faellig || '9999') || (a.zeit || '99').localeCompare(b.zeit || '99') || a.erstellt - b.erstellt));
export const erledigtAm = d => aufgaben().filter(a => (a.erledigtAm && iso(new Date(a.erledigtAm)) === d) || a.log?.some(t => iso(new Date(t)) === d));

export function cockpit(heute = iso()) {
  const o = offen(), gestern = plus(heute, -1);
  const faellig = o.filter(a => a.faellig && a.faellig <= heute && a.status !== 'wartet');
  const wartet = o.filter(a => a.status === 'wartet');
  const begonnen = nachMod(eintraege().filter(e => !e.tagesnotiz && !faellig.includes(e) && !wartet.includes(e) && (
    (e.typ === 'aufgabe' && e.status === 'arbeit') ||
    (['gedanke', 'recherche'].includes(e.typ) && bloecke(e.id).length && iso(new Date(zuletzt(e))) === gestern)))).slice(0, 5);
  return { faellig, wartet, begonnen, projekte: projekteMitBedarf(heute), erledigt: erledigtAm(heute) };
}
/** Projekte, die Aufmerksamkeit brauchen, jeweils mit nachvollziehbarem Grund. */
export function projekteMitBedarf(heute = iso()) {
  const l = [];
  for (const p of eintraege().filter(e => e.typ === 'projekt' && e.status === 'aktiv')) {
    const g = [], a = aufgaben().filter(x => x.projekt === p.id), off = a.filter(x => x.status !== 'erledigt');
    if (p.faellig) { const n = abstand(heute, p.faellig); if (n < 0) g.push(`Frist seit ${-n === 1 ? 'einem Tag' : `${-n} Tagen`} vorbei`); else if (n <= 7) g.push(n === 0 ? 'Frist ist heute' : n === 1 ? 'Frist ist morgen' : `Frist in ${n} Tagen`); }
    const still = abstand(iso(new Date(letzteBewegung(p))), heute);
    if (still >= 10) g.push(`seit ${still} Tagen nichts passiert`);
    if (!off.length && abstand(iso(new Date(p.erstellt)), heute) >= 1) g.push('kein nächster Schritt');
    const spaet = off.filter(x => x.faellig && x.faellig < heute).length;
    if (spaet) g.push(spaet === 1 ? 'eine Aufgabe überfällig' : `${spaet} Aufgaben überfällig`);
    if (g.length) l.push({ p, gruende: g });
  }
  return l;
}
export const letzteBewegung = p => (verweise().get(p.id) || []).reduce((m, x) => Math.max(m, zuletzt(x.e), x.b?.mod || 0), zuletzt(p));

/** Die ganze Geschichte eines Projekts oder einer Person, aus Verbindungen berechnet. */
export function geschichte(id) {
  const l = [];
  for (const { e, stellen } of rueckverweise(id)) {
    const s = stellen.find(x => x.b && x.grund === 'text');
    if (e.typ === 'aufgabe') {
      l.push({ am: e.erstellt, tag: iso(new Date(e.erstellt)), e, was: 'Aufgabe angelegt' });
      for (const t of [...(e.log || []), e.erledigtAm].filter(Boolean)) l.push({ am: t, tag: iso(new Date(t)), e, was: 'erledigt' });
    } else l.push({ am: e.erstellt, tag: e.datum || iso(new Date(e.erstellt)), e, was: typName(e), text: s?.b.text });
  }
  return l.sort((a, b) => b.tag.localeCompare(a.tag) || b.am - a.am);
}

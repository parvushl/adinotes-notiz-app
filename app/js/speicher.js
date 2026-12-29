// Lokaler Speicher. Alles liegt im Arbeitsspeicher (schnelle Suche) und in IndexedDB (dauerhaft).
// Datensätze sind unveränderlich: Jede Änderung erzeugt ein neues Objekt mit neuer Fassung (rev).
export const recs = new Map();
export const syncs = new Map();          // id -> {id, seq, rev, basis}: letzter gemeinsamer Stand mit dem Server
export const meta = {};
export const stand = { gespeichert: null, fehler: null, dauerhaft: true, laeuft: 0 };
const kinder = new Map();                // Eintrag -> Set der Blockkennungen
const hoerer = new Set(), vorher = new Set();
let db = null, v = 0, tx = null, kanal = null, memDateien = new Map(), memVerlauf = [], letzterVerlauf = new Map();

export const uid = () => {
  const a = crypto.getRandomValues(new Uint8Array(16));
  return [...a].map(x => 'abcdefghijklmnopqrstuvwxyz012345'[x & 31]).join('');
};
export const fassung = () => v;
export const kinderVon = id => [...(kinder.get(id) || [])].map(x => recs.get(x));
export const beiAenderung = f => (hoerer.add(f), () => hoerer.delete(f));
export const vorAbgleich = f => (vorher.add(f), () => vorher.delete(f));
export const allesSichern = () => vorher.forEach(f => f());
const melde = (ids, art) => { v++; hoerer.forEach(f => f(ids, art)); };
export const gleich = (a, b) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function setze(r) {
  const alt = recs.get(r.id);
  if (alt?.k === 'b' && alt.e !== r.e) kinder.get(alt.e)?.delete(r.id);
  recs.set(r.id, r);
  if (r.k === 'b') { if (!kinder.has(r.e)) kinder.set(r.e, new Set()); kinder.get(r.e).add(r.id); }
}
const P = q => new Promise((ok, nein) => { q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error); });

export async function oeffne(name = 'adinotes') {
  try {
    const q = indexedDB.open(name, 1);
    q.onupgradeneeded = () => {
      const d = q.result;
      d.createObjectStore('recs', { keyPath: 'id' });
      d.createObjectStore('sync', { keyPath: 'id' });
      d.createObjectStore('dateien', { keyPath: 'id' });
      d.createObjectStore('meta');
      d.createObjectStore('verlauf', { keyPath: 'n', autoIncrement: true }).createIndex('e', 'e');
    };
    db = await P(q);
    db.onversionchange = () => db.close();
    const t = db.transaction(['recs', 'sync', 'meta']);
    const [r, s, mk, mv] = await Promise.all([P(t.objectStore('recs').getAll()), P(t.objectStore('sync').getAll()),
      P(t.objectStore('meta').getAllKeys()), P(t.objectStore('meta').getAll())]);
    r.forEach(setze); s.forEach(x => syncs.set(x.id, x)); mk.forEach((k, i) => meta[k] = mv[i]);
  } catch (e) {
    db = null; stand.dauerhaft = false; stand.fehler = 'Dieser Browser erlaubt keinen dauerhaften Speicher.';
  }
  if (!meta.geraet) await merke('geraet', { id: uid().slice(0, 8), name: geraeteName() });
  if (db && 'BroadcastChannel' in globalThis) {
    kanal = new BroadcastChannel(name);
    kanal.onmessage = async ({ data }) => {
      const t = db.transaction(['recs', 'sync', 'meta']);
      for (const id of data.ids || []) {
        const [r, s] = await Promise.all([P(t.objectStore('recs').get(id)), P(t.objectStore('sync').get(id))]);
        if (r) setze(r); if (s) syncs.set(id, s);
      }
      if (data.meta) meta[data.meta] = await P(t.objectStore('meta').get(data.meta));
      melde(new Set(data.ids || []), 'fremd');
    };
  }
  melde(new Set(), 'start');
}
function geraeteName() {
  const u = globalThis.navigator?.userAgent || '';
  return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android-Handy' : 'Computer';
}

async function schreibe(auftrag) {
  if (!db) return;
  stand.laeuft++;
  try {
    const t = db.transaction(Object.keys(auftrag), 'readwrite');
    for (const [s, liste] of Object.entries(auftrag)) for (const x of liste)
      s === 'meta' ? t.objectStore(s).put(x[1], x[0]) : x.weg ? t.objectStore(s).delete(x.weg) : t.objectStore(s).put(x);
    await new Promise((ok, nein) => { t.oncomplete = ok; t.onerror = t.onabort = () => nein(t.error); });
    if (auftrag.recs) { stand.gespeichert = Date.now(); stand.fehler = null; }
  } catch (e) {
    stand.fehler = e?.name === 'QuotaExceededError' ? 'Der Speicher dieses Geräts ist voll. Die letzte Änderung ist nicht gesichert.'
      : 'Die letzte Änderung konnte nicht gespeichert werden.';
    throw e;
  } finally { stand.laeuft--; hoerer.forEach(f => f(new Set(), 'stand')); }
}
export async function merke(k, wert) {
  meta[k] = wert;
  await schreibe({ meta: [[k, wert]] }).catch(() => {});
  kanal?.postMessage({ meta: k });
}

// ---- Ändern -------------------------------------------------------------
const stapel = [];
/** Bündelt Änderungen zu einem Schritt, der sich als Ganzes zurücknehmen lässt. */
export function aendere(name, f, { rueck = true, grund = 'Bearbeitet' } = {}) {
  if (tx) return f();
  tx = { name, alt: new Map(), neu: new Map() };
  let erg;
  try { erg = f(); } finally {
    const t = tx; tx = null;
    if (t.alt.size) {
      for (const id of t.alt.keys()) t.neu.set(id, recs.get(id));
      if (rueck) { stapel.push(t); if (stapel.length > 100) stapel.shift(); }
      sichere([...t.alt.keys()], t.alt, grund);
      melde(new Set(t.alt.keys()), 'eigen');
    }
  }
  return erg;
}
export function setzeFelder(id, felder) {
  const alt = recs.get(id);
  if (alt && Object.keys(felder).every(k => gleich(alt[k], felder[k]))) return alt;
  if (!tx) return aendere('Änderung', () => setzeFelder(id, felder));
  if (!tx.alt.has(id)) tx.alt.set(id, alt || null);
  const neu = { ...alt, ...felder, id, mod: Date.now(), dev: meta.geraet?.id, rev: uid() };
  for (const k in neu) if (neu[k] === undefined || neu[k] === null) delete neu[k];
  setze(neu);
  return neu;
}
/** Übernimmt fertige Datensätze aus Abgleich oder Einspielen, ohne die Fassung zu ändern. */
export async function uebernimm(liste, syncListe = [], grund = 'Abgleich') {
  const alt = new Map(liste.map(r => [r.id, recs.get(r.id) || null]));
  liste.forEach(setze); syncListe.forEach(s => syncs.set(s.id, s));
  await sichere(liste.map(r => r.id), alt, grund, syncListe);
  if (liste.length) melde(new Set(alt.keys()), 'fremd');
}
export const letzterSchritt = () => stapel.at(-1);
export function zurueck(t = stapel.at(-1)) {
  const i = stapel.indexOf(t);
  if (i < 0) return null;
  stapel.splice(i, 1);
  aendere(`${t.name} zurückgenommen`, () => {
    for (const [id, alt] of t.alt) {
      const neu = t.neu.get(id);
      if (!alt) { setzeFelder(id, { geloescht: Date.now() }); continue; }
      const f = {};
      for (const k of new Set([...Object.keys(alt), ...Object.keys(neu)]))
        if (!['mod', 'dev', 'rev'].includes(k) && !gleich(alt[k], neu[k])) f[k] = alt[k];
      setzeFelder(id, f);
    }
  }, { rueck: false, grund: 'Zurückgenommen' });
  return t.name;
}

// ---- Verlauf --------------------------------------------------------------
const INHALT = ['text', 'titel', 'status', 'faellig', 'projekt', 'ziel', 'quelle', 'tags', 'art', 'geloescht'];
function sichere(ids, alt, grund, syncListe) {
  const jetzt = Date.now(), ver = [];
  for (const id of ids) {
    const a = alt.get(id), n = recs.get(id);
    if (!a || a.leer || INHALT.every(k => gleich(a[k], n[k]))) continue;
    // Beim Tippen reicht ein Stand alle drei Minuten; Abgleich und Rücknahme werden immer festgehalten.
    if (grund === 'Bearbeitet' && !n.geloescht && jetzt - (letzterVerlauf.get(id) || 0) < 18e4) continue;
    letzterVerlauf.set(id, jetzt);
    ver.push({ e: a.k === 'e' ? a.id : a.e, rid: id, am: jetzt, grund, rec: a });
  }
  const auftrag = { recs: ids.map(id => recs.get(id)) };
  if (syncListe?.length) auftrag.sync = syncListe;
  if (ver.length) { if (db) auftrag.verlauf = ver; else memVerlauf.push(...ver); }
  return schreibe(auftrag).then(() => kanal?.postMessage({ ids: [...ids, ...(syncListe || []).map(s => s.id)] }), () => {});
}
export async function verlaufVon(e) {
  const l = db ? await P(db.transaction('verlauf').objectStore('verlauf').index('e').getAll(e)) : memVerlauf.filter(x => x.e === e);
  return l.reverse();
}
/** Papierkorb nach 30 Tagen leeren (nur leere Hülle bleibt für den Abgleich), Verlauf nach 90 Tagen. */
export async function raeumeAuf() {
  const grenze = Date.now() - 30 * 864e5, weg = [];
  for (const r of recs.values()) if (r.geloescht && !r.leer && r.geloescht < grenze) {
    weg.push(r); if (r.k === 'e') weg.push(...kinderVon(r.id).filter(b => !b.leer));
  }
  if (weg.length) {
    const huellen = [...new Set(weg)].map(r => ({ id: r.id, k: r.k, e: r.e, geloescht: r.geloescht || grenze, leer: true, mod: Date.now(), dev: meta.geraet.id, rev: uid() }));
    huellen.forEach(setze);
    await schreibe({ recs: huellen }).catch(() => {});
    melde(new Set(huellen.map(r => r.id)), 'eigen');
  }
  if (db) {
    const t = db.transaction('verlauf', 'readwrite').objectStore('verlauf');
    t.openCursor().onsuccess = ev => { const c = ev.target.result; if (c && c.value.am < Date.now() - 90 * 864e5) { c.delete(); c.continue(); } };
  }
}

// ---- Dateien: bleiben immer auf diesem Gerät -------------------------------
export const dateiSichern = d => db ? schreibe({ dateien: [d] }) : (memDateien.set(d.id, d), Promise.resolve());
export const dateiHolen = id => db ? P(db.transaction('dateien').objectStore('dateien').get(id)) : Promise.resolve(memDateien.get(id));
export const alleDateien = () => db ? P(db.transaction('dateien').objectStore('dateien').getAll()) : Promise.resolve([...memDateien.values()]);
export async function syncVergessen() {
  const ids = [...syncs.keys()]; syncs.clear();
  await schreibe({ sync: ids.map(id => ({ weg: id })) }).catch(() => {});
}
export async function syncSetzen(l) { l.forEach(s => syncs.set(s.id, s)); await schreibe({ sync: l }); }
export async function allesLoeschen(name = 'adinotes') {
  kanal?.close(); db?.close();
  await new Promise(ok => { const q = indexedDB.deleteDatabase(name); q.onsuccess = q.onerror = q.onblocked = ok; });
}

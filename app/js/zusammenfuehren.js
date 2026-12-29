// Führt zwei Stände eines Datensatzes zusammen. Reine Funktion, damit sie sich lückenlos prüfen lässt.
import { gleich } from './speicher.js';
const VERWALTUNG = new Set(['id', 'k', 'mod', 'dev', 'rev', 'erstellt', 'konflikte', 'loeschVorschlag', 'geloescht', 'leer']);
const MENGEN = new Set(['tags', 'alias', 'bezug', 'ignor', 'log']);
const LEISE = new Set(['ord', 'ein', 'vAus', 'erledigtAm', 'fav']); // hier entscheidet der spätere Stand, Text geht dabei nie verloren
export const FELDNAMEN = { text: 'Text', titel: 'Titel', status: 'Status', faellig: 'Fälligkeit', zeit: 'Uhrzeit', projekt: 'Projekt', ziel: 'Ziel', quelle: 'Quelle', typ: 'Art', art: 'Art', wdh: 'Wiederholung', e: 'Ort', ref: 'Verweis' };

const inhalt = r => Object.fromEntries(Object.entries(r).filter(([k]) => !VERWALTUNG.has(k) || k === 'konflikte').sort());
export const inhaltGleich = (a, b) => gleich(inhalt(a), inhalt(b)) && !a.geloescht === !b.geloescht;

function menge(basis = [], a = [], b = []) {
  const K = x => JSON.stringify(x), B = new Set(basis.map(K)), sa = new Set(a.map(K)), sb = new Set(b.map(K)), erg = [];
  for (const x of [...a, ...b]) { const k = K(x); if (erg.some(y => K(y) === k)) continue; if (B.has(k) ? sa.has(k) && sb.has(k) : true) erg.push(x); }
  return erg.length ? erg : undefined;
}
/**
 * basis: letzter gemeinsamer Stand (oder null), mein: hier geändert, dein: vom anderen Gerät.
 * Liefert den neuen Datensatz ohne rev/mod/dev sowie die Zahl offener Konflikte.
 */
export function fuehreZusammen(basis, mein, dein) {
  const b = basis || {}, neu = {};
  if (mein.leer || dein.leer) { // endgültig gelöscht trifft auf geändert: Änderung gewinnt
    const voll = mein.leer ? dein : mein;
    if (voll.leer || voll.geloescht || (basis && inhaltGleich(basis, voll))) return { rec: { ...(mein.leer ? mein : dein) }, konflikte: 0 };
    return { rec: { ...voll, loeschVorschlag: { dev: (mein.leer ? mein : dein).dev, am: (mein.leer ? mein : dein).geloescht } }, konflikte: 1 };
  }
  const spaeter = mein.mod >= dein.mod ? mein : dein, konflikte = menge(b.konflikte, mein.konflikte, dein.konflikte) || [];
  let neue = 0;
  for (const k of new Set([...Object.keys(mein), ...Object.keys(dein)])) {
    if (VERWALTUNG.has(k)) continue;
    const m = mein[k], d = dein[k], bw = b[k];
    if (gleich(m, d)) neu[k] = m;
    else if (MENGEN.has(k)) neu[k] = menge(bw, m, d);
    else if (basis && gleich(m, bw)) neu[k] = d;
    else if (basis && gleich(d, bw)) neu[k] = m;
    else if (LEISE.has(k)) neu[k] = spaeter[k];
    else if (!basis && (m == null || d == null || m === '' || d === '')) neu[k] = m || d;
    else { neu[k] = m; neue++; konflikte.push({ feld: k, wert: d ?? null, dev: dein.dev, am: dein.mod }); }
  }
  if (konflikte.length) neu.konflikte = konflikte;
  // Gelöscht gegen geändert: Die Änderung gewinnt, die Löschung wird zum Vorschlag.
  if (mein.geloescht && dein.geloescht) neu.geloescht = Math.min(mein.geloescht, dein.geloescht);
  else if (mein.geloescht || dein.geloescht) {
    const weg = mein.geloescht ? mein : dein, da = mein.geloescht ? dein : mein;
    if (basis?.geloescht) { /* auf einem Gerät wiederhergestellt */ }
    else if (basis && inhaltGleich(basis, da)) neu.geloescht = weg.geloescht;
    else { neu.loeschVorschlag = { dev: weg.dev, am: weg.geloescht }; neue++; }
  }
  if (!neu.geloescht && !neu.loeschVorschlag) {
    const lv = [mein, dein].find(r => r.loeschVorschlag && !gleich(r.loeschVorschlag, b.loeschVorschlag)) || (mein.loeschVorschlag && dein.loeschVorschlag ? mein : null);
    if (lv) neu.loeschVorschlag = lv.loeschVorschlag;
  }
  const e = [mein.erstellt, dein.erstellt].filter(Boolean); if (e.length) neu.erstellt = Math.min(...e);
  for (const k in neu) if (neu[k] === undefined || neu[k] === null) delete neu[k];
  return { rec: { ...neu, id: mein.id, k: mein.k }, konflikte: neue };
}

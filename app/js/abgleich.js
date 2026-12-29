// Abgleich: Der Server ist nur ein Briefkasten für verschlüsselte Pakete. Fällt er aus, arbeitet die App einfach weiter.
import { recs, syncs, meta, merke, uebernimm, uid, beiAenderung, allesSichern, syncVergessen, syncSetzen, kinderVon } from './speicher.js';
import { fuehreZusammen, inhaltGleich } from './zusammenfuehren.js';
import * as K from './krypto.js';
import { KONFIG } from './konfig.js';

export const lage = { laeuft: false, fehler: null, pause: null, konflikte: 0, zuGross: 0 };
const hoerer = new Set();
export const beiLage = f => (hoerer.add(f), () => hoerer.delete(f));
const sag = () => hoerer.forEach(f => f());
export const aktiv = () => !!meta.tresor;
const schmutzig = r => syncs.get(r.id)?.rev !== r.rev && !(r.leer && !syncs.has(r.id));
export const ausstehend = () => aktiv() ? [...recs.values()].filter(schmutzig) : [];
const PAKET = 150, MAXBYTES = 700_000, MAXREC = 300_000;

class Grenze extends Error {}
async function ruf(pfad, art = 'GET', daten, zugang) {
  let r;
  try {
    r = await fetch(KONFIG.api + pfad, { method: art, cache: 'no-store', headers: { ...(daten ? { 'content-type': 'application/json' } : {}), ...(zugang ? { authorization: `Bearer ${zugang}` } : {}) }, body: daten && JSON.stringify(daten) });
  } catch { throw new Error('Keine Verbindung zum Abgleich.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 429) throw new Grenze(j.fehler || 'Die kostenlose Tagesgrenze ist erreicht.');
  if (r.status === 507) throw new Error(j.fehler || 'Dein Speicherplatz auf dem Server ist voll.');
  if (!r.ok || (r.status !== 204 && !r.headers.get('content-type')?.includes('json'))) throw Object.assign(new Error(j.fehler || 'Der Abgleich antwortet nicht wie erwartet.'), { code: r.status });
  return j;
}
// ---- Einrichten -------------------------------------------------------------
export function pruefePassphrase(p) {
  if (p.length < 10) return 'Mindestens zehn Zeichen. Drei bis vier zufällige Wörter sind leichter zu merken als Sonderzeichen.';
  if (/^(.)\1+$|^\d+$/.test(p)) return 'Bitte nicht nur Ziffern oder ein einziges Zeichen.';
  return null;
}
export async function einrichten(passphrase) {
  const code = await K.neuerCode(), not = await K.neuerCode(), haupt = K.neuerHauptschluessel();
  const c = await K.liesCode(code), id = await K.tresorId(c), bund = await K.schluesselbund(haupt);
  await ruf('/tresor', 'POST', { id, zugang: bund.zugang, huelle: await K.huellen(haupt, c, passphrase, await K.liesCode(not)) });
  await starte(id, code, bund);
  return { code, not };
}
async function starte(id, code, bund) {
  await syncVergessen();
  await merke('seit', 0); await merke('abgeglichen', null);
  await merke('tresor', { id, code, bund });
  lage.fehler = lage.pause = null;
  await jetzt();
}
export async function verbinden(codeText, passphrase) {
  const c = await K.liesCode(codeText), id = await K.tresorId(c), h = await holeHuelle(id);
  await starte(id, codeText.toUpperCase().trim(), await K.schluesselbund(await K.mitPassphrase(h, c, passphrase)));
}
export async function wiederherstellen(codeText, notText, neuePassphrase) {
  const c = await K.liesCode(codeText), n = await K.liesCode(notText), id = await K.tresorId(c), h = await holeHuelle(id);
  const haupt = await K.mitBlatt(h, n), bund = await K.schluesselbund(haupt);
  await ruf(`/tresor/${id}`, 'PUT', { huelle: { ...h, ...await K.huellen(haupt, c, neuePassphrase) } }, bund.zugang);
  await starte(id, codeText.toUpperCase().trim(), bund);
}
const holeHuelle = id => ruf(`/tresor/${id}`).then(j => j.huelle, e => { throw e.code === 404 ? new Error('Zu diesem Code gibt es keine Daten auf dem Server.') : e; });
export async function neuesBlatt(passphrase, neuePassphrase) {
  const t = meta.tresor, c = await K.liesCode(t.code), h = await holeHuelle(t.id), haupt = await K.mitPassphrase(h, c, passphrase);
  const not = await K.neuerCode();
  await ruf(`/tresor/${t.id}`, 'PUT', { huelle: await K.huellen(haupt, c, neuePassphrase || passphrase, await K.liesCode(not)) }, t.bund.zugang);
  return { code: t.code, not };
}
export async function trennen(auchServer) {
  const t = meta.tresor;
  if (auchServer) await ruf(`/tresor/${t.id}`, 'DELETE', null, t.bund.zugang);
  await merke('tresor', null); await merke('seit', 0); await syncVergessen();
  lage.fehler = lage.pause = null; sag();
}
export const belegung = () => ruf(`/tresor/${meta.tresor.id}/belegung`, 'GET', null, meta.tresor.bund.zugang);

// ---- Lauf -----------------------------------------------------------------
let wartet = null;
export function jetzt() {
  if (!aktiv()) return Promise.resolve();
  const lauf = () => abgleichen().catch(e => {
    if (e instanceof Grenze) { const m = new Date(); m.setUTCHours(24, 5, 0, 0); lage.pause = { text: e.message, bis: m.getTime() }; }
    else lage.fehler = e.message;
  }).finally(() => { lage.laeuft = false; sag(); });
  // Nur ein Fenster gleicht ab, auch wenn die App mehrfach offen ist.
  return wartet ||= (navigator.locks ? navigator.locks.request('adinotes-abgleich', lauf) : lauf()).finally(() => { wartet = null; });
}
async function abgleichen() {
  const t = meta.tresor; if (!t) return;
  lage.laeuft = true; sag();
  const gesendet = new Set(); // in diesem Lauf angenommen, also ohne Kenntnis fremder Löschungen geschrieben
  for (let runde = 0; runde < 200; runde++) {
    allesSichern(); // Halb Getipptes gehört vor dem Zusammenführen in den Speicher.
    const paket = [], bytes = { n: 0 }; lage.zuGross = 0;
    const alle = ausstehend();
    for (const r of alle) {
      const kid = await K.kennung(t.bund, r.id), daten = await K.verschluessele(t.bund, t.id, kid, r);
      if (daten.length > MAXREC) { lage.zuGross++; continue; }
      if (paket.length >= PAKET || bytes.n + daten.length > MAXBYTES) break;
      bytes.n += daten.length; paket.push({ r, kid, daten, basis: syncs.get(r.id)?.seq || 0 });
    }
    const a = await ruf(`/abgleich/${t.id}`, 'POST', { seit: meta.seit || 0, aenderungen: paket.map(({ kid, daten, basis }) => ({ id: kid, daten, basis })) }, t.bund.zugang);
    if (meta.tresor?.id !== t.id) return;
    if (a.stand < (meta.seit || 0)) { await syncVergessen(); await merke('seit', 0); continue; } // Server wurde geleert: alles neu hochladen
    const nachKid = new Map(paket.map(p => [p.kid, p]));
    await syncSetzen(a.angenommen.map(({ id, seq }) => { const { r } = nachKid.get(id); gesendet.add(r.id); return { id: r.id, seq, rev: r.rev, basis: r }; }));
    await empfange(t, a.neu, gesendet);
    await merke('seit', a.bis);
    lage.fehler = lage.pause = null;
    if (!a.mehr && !ausstehend().length) break;
    if (!a.mehr && !a.neu.length && !a.angenommen.length) break; // nur noch zu große Einträge übrig
  }
  await merke('abgeglichen', Date.now());
}
async function empfange(t, liste, gesendet) {
  if (!liste.length) return;
  const klar = [];
  for (const x of liste) klar.push({ seq: x.seq, r: await K.entschluessele(t.bund, t.id, x.id, x.daten) });
  allesSichern();
  const neu = [], sync = [], beruehrt = [];
  for (const { seq, r } of klar) {
    const s = syncs.get(r.id); if (s && s.seq >= seq) continue;
    const lokal = recs.get(r.id);
    sync.push({ id: r.id, seq, rev: r.rev, basis: r });
    if (!lokal || !schmutzig(lokal)) { neu.push(r); beruehrt.push(r); continue; }
    const { rec, konflikte } = fuehreZusammen(s?.basis, lokal, r);
    if (inhaltGleich(rec, r) && !konflikte && !rec.loeschVorschlag === !r.loeschVorschlag) neu.push(r);
    else neu.push({ ...rec, mod: Date.now(), dev: meta.geraet.id, rev: uid() });
    beruehrt.push(r); lage.konflikte += konflikte;
  }
  // Eintrag hier gelöscht, dort ein Absatz darin geändert (oder umgekehrt): Die Änderung gewinnt.
  const im = new Map(neu.map(r => [r.id, r])), hole = id => im.get(id) || recs.get(id);
  const retten = new Map();
  for (const r of beruehrt) {
    if (r.k === 'b' && !r.geloescht && !r.leer) { const e = hole(r.e), v = recs.get(r.e); if (e?.geloescht && v && !im.has(r.e) && (schmutzig(v) || (meta.abgeglichen && r.dev !== v.dev))) retten.set(e.id, e); }
    if (r.k === 'e' && r.geloescht && !r.leer) { const e = hole(r.id); if (e.geloescht && kinderVon(r.id).some(b => !b.geloescht && !b.leer && (schmutzig(b) || gesendet.has(b.id)))) retten.set(e.id, e); }
  }
  for (const e of retten.values()) {
    const { geloescht, ...rest } = e;
    im.set(e.id, { ...rest, loeschVorschlag: { dev: e.dev, am: geloescht }, mod: Date.now(), dev: meta.geraet.id, rev: uid() });
    lage.konflikte++;
  }
  await uebernimm([...im.values()], sync);
}
// ---- Zeitplan ----------------------------------------------------------------
let uhr = null, letzter = 0;
const plane = ms => { clearTimeout(uhr); uhr = setTimeout(tick, ms); };
async function tick() {
  if (aktiv() && document.visibilityState === 'visible' && navigator.onLine !== false) {
    if (lage.pause && Date.now() - letzter < 30 * 6e4 && Date.now() < lage.pause.bis) return plane(6e4);
    letzter = Date.now(); await jetzt();
  }
  plane(lage.fehler ? 3e4 : 7e3);
}
export function dauerlauf() {
  beiAenderung((ids, art) => { if (art === 'eigen' && aktiv() && !lage.pause) plane(1500); });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? plane(100) : aktiv() && !lage.pause && ausstehend().length && jetzt());
  addEventListener('online', () => plane(300));
  plane(500);
}

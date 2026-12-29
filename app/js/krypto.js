// Verschlüsselung auf dem Gerät. Passphrase und Codes verlassen es nie.
//
//   Verbindungscode (120 Zufallsbits) ─┬─> Kennung des Tresors (Einbahnstraße)
//                                      └─> zusammen mit der Passphrase ─> öffnet Hülle A ─┐
//   Wiederherstellungscode (120 Bits) ───> öffnet Hülle B ────────────────────────────────┴─> Hauptschlüssel
//   Hauptschlüssel ─> Datenschlüssel (AES-256-GCM), Kennungsschlüssel (HMAC), Zugangsnachweis
//
// Weil der Code in den Schlüssel eingeht, kann auch eine schwache Passphrase nicht vom Server aus durchprobiert werden.
const S = crypto.subtle, te = new TextEncoder(), td = new TextDecoder();
export const b64 = a => { let s = ''; a = new Uint8Array(a); for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
export const von64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64u = a => b64(a).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const RUNDEN = 600000, ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // ohne I, L, O, U

function kodiere(bytes) {
  let bits = 0, n = 0, s = '';
  for (const x of bytes) { n = (n << 8) | x; bits += 8; while (bits >= 5) { bits -= 5; s += ALPHA[(n >> bits) & 31]; n &= (1 << bits) - 1; } }
  return s;
}
async function pruefzeichen(bytes) { return kodiere(new Uint8Array(await S.digest('SHA-256', bytes)).slice(0, 5)).slice(0, 4); }
export async function neuerCode() {
  const b = crypto.getRandomValues(new Uint8Array(15));
  return (kodiere(b) + await pruefzeichen(b)).match(/.{4}/g).join('-');
}
export async function liesCode(text) {
  const s = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 28 || [...s].some(c => !ALPHA.includes(c))) throw new Error('Der Code ist unvollständig. Er hat sieben Gruppen zu je vier Zeichen.');
  const b = new Uint8Array(15); let bits = 0, n = 0, i = 0;
  for (const c of s.slice(0, 24)) { n = (n << 5) | ALPHA.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; b[i++] = n >> bits; n &= (1 << bits) - 1; } }
  if (await pruefzeichen(b) !== s.slice(24)) throw new Error('Der Code enthält einen Tippfehler.');
  return b;
}
async function ableiten(quelle, zweck, laenge = 32) {
  const k = await S.importKey('raw', quelle, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('adiNotes 1'), info: te.encode(zweck) }, k, laenge * 8));
}
const aes = (b, art) => S.importKey('raw', b, 'AES-GCM', false, art);
export const tresorId = async code => b64u(await ableiten(code, 'tresor', 18));
async function ausPassphrase(passphrase, code) {
  const p = await S.importKey('raw', te.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const g = new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: await ableiten(code, 'salz', 16), iterations: RUNDEN }, p, 256));
  const z = new Uint8Array(47); z.set(g); z.set(code, 32);
  return ableiten(z, 'huelle-passphrase');
}
async function huelle(schluessel, haupt) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), k = await aes(schluessel, ['encrypt']);
  return b64(iv) + '.' + b64(await S.encrypt({ name: 'AES-GCM', iv }, k, haupt));
}
async function enthuelle(schluessel, h) {
  const [iv, d] = h.split('.').map(von64);
  return new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv }, await aes(schluessel, ['decrypt']), d));
}
export async function huellen(haupt, code, passphrase, notcode) {
  return { a: await huelle(await ausPassphrase(passphrase, code), haupt), ...(notcode ? { b: await huelle(await ableiten(notcode, 'huelle-blatt'), haupt) } : {}) };
}
export const neuerHauptschluessel = () => crypto.getRandomValues(new Uint8Array(32));
export async function mitPassphrase(h, code, passphrase) {
  const k = await ausPassphrase(passphrase, code);
  try { return await enthuelle(k, h.a); } catch { throw new Error('Die Passphrase passt nicht zu diesem Code.'); }
}
export async function mitBlatt(h, notcode) {
  const k = await ableiten(notcode, 'huelle-blatt');
  try { return await enthuelle(k, h.b); } catch { throw new Error('Der Wiederherstellungscode passt nicht zu diesem Verbindungscode.'); }
}
/** Arbeitsschlüssel; nicht auslesbar, dürfen deshalb auf dem Gerät liegen. */
export async function schluesselbund(haupt) {
  return {
    daten: await S.importKey('raw', await ableiten(haupt, 'daten'), 'AES-GCM', false, ['encrypt', 'decrypt']),
    kennung: await S.importKey('raw', await ableiten(haupt, 'kennung'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
    zugang: b64u(await ableiten(haupt, 'zugang')),
  };
}
export const kennung = async (bund, id) => b64u(new Uint8Array(await S.sign('HMAC', bund.kennung, te.encode(id))).slice(0, 18));
export async function verschluessele(bund, tresor, kid, rec) {
  let t = te.encode(JSON.stringify(rec));
  // Auf volle 256 Byte auffüllen, damit die genaue Länge einer Notiz nicht ablesbar ist.
  const voll = new Uint8Array(Math.ceil((t.length + 1) / 256) * 256).fill(32); voll.set(t);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + '.' + b64(await S.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(`${tresor}|${kid}`) }, bund.daten, voll));
}
export async function entschluessele(bund, tresor, kid, daten) {
  const [iv, d] = daten.split('.').map(von64);
  return JSON.parse(td.decode(await S.decrypt({ name: 'AES-GCM', iv, additionalData: te.encode(`${tresor}|${kid}`) }, bund.daten, d)));
}

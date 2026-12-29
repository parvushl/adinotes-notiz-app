// Kleine ZIP-Werkzeuge ohne Fremdbibliothek. Schreibt unverdichtet, liest unverdichtet und verdichtet (Deflate).
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc = a => { let c = ~0; for (let i = 0; i < a.length; i++) c = T[(c ^ a[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function packe(dateien) {
  const te = new TextEncoder(), teile = [], zentral = []; let pos = 0;
  const d = new Date(), zeit = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, tag = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  const kopf = (sig, n, c, l, extra) => {
    const b = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0;
    const w = (g, v) => { g === 4 ? b.setUint32(o, v, true) : b.setUint16(o, v, true); o += g; };
    w(4, sig); if (extra != null) w(2, 20); w(2, 20); w(2, 0x800); w(2, 0); w(2, zeit); w(2, tag); w(4, c); w(4, l); w(4, l); w(2, n); w(2, 0);
    if (extra != null) { w(2, 0); w(2, 0); w(2, 0); w(4, 0); w(4, extra); }
    return new Uint8Array(b.buffer);
  };
  for (const f of dateien) {
    const n = te.encode(f.name), i = typeof f.daten === 'string' ? te.encode(f.daten) : f.daten, c = crc(i);
    zentral.push(kopf(0x02014b50, n.length, c, i.length, pos), n);
    const k = kopf(0x04034b50, n.length, c, i.length); teile.push(k, n, i); pos += k.length + n.length + i.length;
  }
  const groesse = zentral.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, dateien.length, true); e.setUint16(10, dateien.length, true); e.setUint32(12, groesse, true); e.setUint32(16, pos, true);
  return new Blob([...teile, ...zentral, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
export async function entpacke(puffer, maxGesamt = 500e6) {
  const a = new Uint8Array(puffer), d = new DataView(a.buffer, a.byteOffset, a.byteLength), aus = [];
  let e = a.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Das ist keine lesbare ZIP-Datei.');
  let p = d.getUint32(e + 16, true), gesamt = 0;
  for (let i = d.getUint16(e + 10, true); i > 0; i--) {
    if (d.getUint32(p, true) !== 0x02014b50) throw new Error('Die ZIP-Datei ist beschädigt.');
    const art = d.getUint16(p + 10, true), soll = d.getUint32(p + 16, true), l = d.getUint32(p + 20, true), gr = d.getUint32(p + 24, true);
    const nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), kl = d.getUint16(p + 32, true), o = d.getUint32(p + 42, true);
    const name = new TextDecoder().decode(a.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + kl;
    if (name.endsWith('/') || name.startsWith('__MACOSX')) continue;
    if ((gesamt += gr) > maxGesamt) throw new Error('Die ZIP-Datei ist entpackt zu groß.');
    const s = o + 30 + d.getUint16(o + 26, true) + d.getUint16(o + 28, true), roh = a.slice(s, s + l);
    let daten;
    if (art === 0) daten = roh;
    else if (art === 8) daten = new Uint8Array(await new Response(new Blob([roh]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else throw new Error(`„${name}“ nutzt ein nicht unterstütztes Packverfahren.`);
    if (crc(daten) !== soll) throw new Error(`„${name}“ in der ZIP-Datei ist beschädigt.`);
    aus.push({ name, daten });
  }
  return aus;
}
export const alsText = b => new TextDecoder().decode(b);

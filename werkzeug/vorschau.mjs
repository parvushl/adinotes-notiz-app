// Baut eine klickbare Vorschau ohne Server in vorschau/ (Beispieldaten, kein Abgleich, kein Download).
import { cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
const Q = new URL('../app/', import.meta.url).pathname, Z = new URL('../vorschau/', import.meta.url).pathname;
rmSync(Z, { recursive: true, force: true }); cpSync(Q, Z, { recursive: true });
for (const f of ['sw.js', '_headers', 'manifest.webmanifest', 'js/fremd']) rmSync(Z + f, { recursive: true, force: true });
const k = `${Z}js/konfig.js`; writeFileSync(k, readFileSync(k, 'utf8').replace('vorschau: false', 'vorschau: true'));
writeFileSync(`${Z}index.html`, readFileSync(`${Z}index.html`, 'utf8').replace(/<link rel="manifest".*\n/, '').replace('content="adiNotes ist', 'content="Vorschau mit Beispieldaten: adiNotes ist'));

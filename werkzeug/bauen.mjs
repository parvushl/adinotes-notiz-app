// Schreibt den Service Worker mit der Liste aller Dateien und einer Fassung, die sich bei jeder Änderung ändert.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
const W = new URL('../app/', import.meta.url).pathname, l = [];
(function geh(p) { for (const n of readdirSync(W + p).sort()) { const x = p + n; if (statSync(W + x).isDirectory()) geh(`${x}/`); else if (!/^(sw\.js|_headers)$/.test(x)) l.push(x); } })('');
const f = createHash('sha256'); l.forEach(x => f.update(x).update(readFileSync(W + x))); const v = f.digest('hex').slice(0, 12);
writeFileSync(`${W}sw.js`, `// Erzeugt von werkzeug/bauen.mjs. Nicht von Hand ändern.
const FASSUNG = 'adinotes-${v}', DATEIEN = ${JSON.stringify(['./', ...l.filter(x => x !== 'index.html')])};
self.addEventListener('install', e => e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('adinotes-') && x !== FASSUNG).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'uebernehmen') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;
  e.respondWith(caches.open(FASSUNG).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : self.clients.openWindow('./#heute'))); });
`);
console.log(`Service Worker ${v}, ${l.length} Dateien`);

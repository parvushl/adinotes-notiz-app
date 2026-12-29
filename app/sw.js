// Erzeugt von werkzeug/bauen.mjs. Nicht von Hand ändern.
const FASSUNG = 'adinotes-433f7f17d6bc', DATEIEN = ["./","js/abgleich.js","js/app.js","js/beispiele.js","js/datum.js","js/editor.js","js/einstellungen.js","js/eintrag.js","js/erkennung.js","js/fremd/qrcode.js","js/konfig.js","js/konflikt.js","js/krypto.js","js/markdown.js","js/modell.js","js/netz.js","js/seiten.js","js/speicher.js","js/suche.js","js/text.js","js/ui.js","js/vorschlag.js","js/zip.js","js/zusammenfuehren.js","manifest.webmanifest","stil.css","symbole/180.png","symbole/192.png","symbole/512.png","symbole/symbol.svg"];
self.addEventListener('install', e => e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('adinotes-') && x !== FASSUNG).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'uebernehmen') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;
  e.respondWith(caches.open(FASSUNG).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : self.clients.openWindow('./#heute'))); });

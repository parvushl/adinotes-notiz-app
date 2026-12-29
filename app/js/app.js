import * as S from './speicher.js';
import * as M from './modell.js';
import * as A from './abgleich.js';
import { h, icon, knopf, allesNeu, dialog, hinweis, waehle, adresse } from './ui.js';
import { seite, alleZu } from './eintrag.js';
import * as P from './seiten.js';
import { KONFIG } from './konfig.js';
import { iso, uhrzeit, vorZeit } from './datum.js';
import { falte } from './text.js';

const $ = s => document.querySelector(s), haupt = $('main'), feld = $('#suche'), aus = new Set();
const BEREICHE = [['heute', 'Heute'], ['notizen', 'Notizen'], ['projekte', 'Projekte'], ['aufgaben', 'Aufgaben'], ['themen', 'Themen']];
let letzteSeite = '#heute', tag = iso(), pos = new Map(), jetztHash = '';

export async function ausVorlage() {
  const v = await waehle('Vorlage', q => [...M.vorlagen().map(e => ({ name: M.titelVon(e), neben: 'eigene Vorlage', wert: e })), ...M.VORLAGEN.map(x => ({ name: x.titel, wert: x }))].filter(o => falte(o.name).includes(falte(q)))); if (!v) return;
  let e; S.aendere('Aus Vorlage', () => { e = M.neu(v.typ, `${v.titel} ${iso().split('-').reverse().join('.')}`); M.vorlageEinsetzen(v, e.id); }); location.hash = adresse(e);
}
async function zeige() {
  const r = decodeURIComponent(location.hash.slice(1)) || 'heute';
  if (jetztHash) pos.set(jetztHash, scrollY); S.allesSichern(); alleZu(); document.querySelectorAll('.editor').forEach(e => e._ende?.());
  let el, bereich = r.split('-')[0];
  if (r.startsWith('verbinden-')) { const E = await import('./einstellungen.js'); history.replaceState(null, '', '#sicherung'); el = E.einstellungen(); setTimeout(() => E.verbinden(r.slice(10)), 50); bereich = ''; }
  else if (r.startsWith('e-')) {
    const id = r.slice(2), e = M.eintrag(id); el = seite(id); bereich = { projekt: 'projekte', aufgabe: 'aufgaben', thema: 'themen' }[e?.typ] || 'notizen';
    if (e && !e.geloescht) S.merke('zuletzt', [id, ...(S.meta.zuletzt || []).filter(x => x !== id)].slice(0, 12));
  } else if (r === 'suche') el = P.suchseite(feld.value, aus, suchen);
  else if (r === 'netz') { el = (await import('./netz.js')).netz(); bereich = 'themen'; }
  else if (r === 'sicherung' || r === 'impressum') { const E = await import('./einstellungen.js'); el = r === 'impressum' ? E.impressum() : E.einstellungen(); }
  else if (bereich === 'aufgaben') el = P.aufgaben(r.split('-')[1] || S.meta.ansicht);
  else el = (P[['notizen', 'projekte', 'themen'].includes(bereich) ? bereich : (bereich = 'heute')])();
  if (bereich === 'aufgaben' && r.split('-')[1] && S.meta.ansicht !== r.split('-')[1]) S.merke('ansicht', r.split('-')[1]);
  if (r !== 'suche') { letzteSeite = location.hash || '#heute'; feld.value = ''; aus.clear(); }
  haupt.replaceChildren(el, fuss()); document.body.dataset.seite = bereich;
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.dataset.b === bereich));
  if (r !== 'suche' || jetztHash !== 'suche') scrollTo(0, r === 'suche' ? 0 : pos.get(r) || 0); jetztHash = r;
  document.title = r.startsWith('e-') && M.eintrag(r.slice(2)) ? `${M.titelVon(M.eintrag(r.slice(2)))} – adiNotes` : 'adiNotes';
}
function fuss() {
  return h('footer', {}, h('a', { class: 'startseite', href: KONFIG.startseite || '#heute' }, 'Startseite'), h('p', {}, h('a', { href: '#sicherung' }, 'Sicherung und Abgleich'), h('a', { href: '#impressum' }, 'Impressum und Projektinfo')), KONFIG.vorschau && h('p', { class: 'ruhig' }, 'Vorschau mit erfundenen Beispieldaten. Eingaben bleiben nur in diesem Browser.'));
}
function suchen(q, neuAus) { if (q !== feld.value) feld.value = q; if (!neuAus) aus.clear(); if (location.hash === '#suche') zeige(); else location.hash = '#suche'; }
feld.addEventListener('input', () => { if (feld.value.trim()) suchen(feld.value); else if (location.hash === '#suche') location.hash = letzteSeite; });
feld.addEventListener('focus', () => { if (location.hash !== '#suche' && !feld.value) location.hash = '#suche'; });
feld.addEventListener('keydown', e => { if (e.key === 'Escape') { feld.value = ''; feld.blur(); location.hash = letzteSeite; } if (e.key === 'Enter') { e.preventDefault(); $('main .zeile .titel')?.click(); feld.blur(); } });
addEventListener('suche', e => suchen(e.detail));
addEventListener('hashchange', zeige);
addEventListener('anlegen', e => {
  const n = e.detail; dialog(`„${n}“ hat noch keine Seite`, zu => [h('p', {}, 'Als was soll sie entstehen? Alle bisherigen Verlinkungen zeigen dann dorthin.'), h('div', { class: 'menue' }, [['Person', 'thema', { art: 'Person' }], ['Thema', 'thema', { art: 'Thema' }], ['Ort', 'thema', { art: 'Ort' }], ['Projekt', 'projekt', {}], ['Notiz', 'gedanke', {}]].map(([t, typ, f]) => knopf(t, () => { zu(); M.neu(typ, n, f); hinweis(`${t} „${n}“ angelegt.`, S.letzterSchritt()); })))]);
});
document.addEventListener('neuzeichnen', allesNeu);
document.addEventListener('keydown', e => {
  const tippt = e.target.matches?.('input, textarea, select');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); feld.focus(); }
  else if (!tippt && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); const n = S.zurueck(); hinweis(n ? `Zurückgenommen: ${n}.` : 'Nichts zum Zurücknehmen.'); }
  else if (!tippt && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) { if (e.key === '/') { e.preventDefault(); feld.focus(); } if (e.key === 'n') { e.preventDefault(); location.hash = '#heute'; setTimeout(() => $('#schnell')?.focus(), 60); } }
});
// ---- Ehrliche Standanzeige ----
function standanzeige() {
  const el = $('#stand'), l = A.lage, o = A.aktiv() ? A.ausstehend().length : 0; let t, schlecht = false;
  if (S.stand.fehler) { t = S.stand.dauerhaft ? 'Nicht gespeichert' : 'Speichert nicht dauerhaft'; schlecht = true; }
  else if (A.aktiv() && l.laeuft) t = 'Gleicht ab …';
  else if (A.aktiv() && (l.pause || l.fehler)) { t = `${l.pause ? 'Abgleich pausiert' : 'Nicht abgeglichen'}, zuletzt ${S.meta.abgeglichen ? vorZeit(S.meta.abgeglichen) : 'nie'}`; schlecht = true; }
  else if (A.aktiv() && S.meta.abgeglichen) t = o ? 'Gespeichert, Abgleich folgt' : `Abgeglichen ${iso(new Date(S.meta.abgeglichen)) === iso() ? uhrzeit(S.meta.abgeglichen) : vorZeit(S.meta.abgeglichen)}`;
  else t = S.stand.gespeichert ? `Gespeichert ${uhrzeit(S.stand.gespeichert)}` : 'Auf diesem Gerät';
  if (el.textContent !== t) el.textContent = t; el.classList.toggle('schlecht', schlecht); el.title = S.stand.fehler || l.fehler || l.pause?.text || '';
}
// ---- Erinnern, solange die App offen ist ----
function erinnere() {
  const d = iso(); if (d !== tag) { tag = d; if (!document.activeElement?.matches('textarea, input')) zeige(); }
  navigator.setAppBadge && (M.cockpit(d).faellig.length ? navigator.setAppBadge(M.cockpit(d).faellig.length) : navigator.clearAppBadge()).catch?.(() => {});
  if (KONFIG.vorschau) return; const z = uhrzeit(Date.now()), schon = S.meta.erinnert?.tag === d ? S.meta.erinnert.ids : [];
  const l = M.offen().filter(a => a.faellig === d && a.zeit && a.zeit <= z && !schon.includes(a.id)); if (!l.length) return;
  S.merke('erinnert', { tag: d, ids: [...schon, ...l.map(a => a.id)] });
  for (const a of l) { hinweis(`${a.zeit === z ? 'Jetzt fällig' : `Fällig seit ${a.zeit} Uhr`}: ${M.titelVon(a)}`); if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification(M.titelVon(a), { body: `Fällig um ${a.zeit} Uhr`, tag: a.id, icon: 'symbole/192.png', silent: true })); }
}
// ---- Start ----
$('nav').append(...BEREICHE.map(([b, n]) => h('a', { href: `#${b}`, 'data-b': b }, h('i', { 'aria-hidden': 'true' }), n)));
$('.suchfeld').prepend(icon('lupe'));
await S.oeffne();
const geteilt = new URLSearchParams(location.search);
if (['titel', 'text', 'url'].some(k => geteilt.get(k))) { P.setzeEntwurf([...new Set(['titel', 'text', 'url'].map(k => geteilt.get(k)).filter(Boolean))].join('\n')); }
if (location.search) history.replaceState(null, '', location.pathname + (location.hash || '#heute'));
if (KONFIG.vorschau && !S.meta.vorschauGefuellt) { (await import('./beispiele.js')).ladeBeispiele(); await S.merke('vorschauGefuellt', true); }
let geplant = false;
S.beiAenderung((ids, art) => { standanzeige(); if (art === 'stand' || geplant) return; geplant = true; queueMicrotask(() => { geplant = false; if (location.hash === '#suche') { if (!haupt.contains(document.activeElement)) zeige(); } else allesNeu(); }); });
A.beiLage(() => { standanzeige(); if (location.hash === '#sicherung') allesNeu(); });
await zeige(); standanzeige(); erinnere(); setInterval(() => { erinnere(); standanzeige(); }, 3e4);
addEventListener('pagehide', S.allesSichern); document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' ? S.allesSichern() : erinnere());
if (S.meta.tage?.at(-1) !== iso()) S.merke('tage', [...(S.meta.tage || []), iso()].slice(-400));
S.raeumeAuf();
if (geteilt.has('neu') || geteilt.has('text') || geteilt.has('titel') || geteilt.has('url')) $('#schnell')?.dispatchEvent(new Event('input')), $('#schnell')?.focus();
if (!KONFIG.vorschau) {
  navigator.storage?.persist?.().then(x => S.merke('dauerhaft', x));
  A.dauerlauf();
  navigator.serviceWorker?.register('sw.js').then(r => r.addEventListener('updatefound', () => { const n = r.installing; n?.addEventListener('statechange', () => { if (n.state === 'installed' && navigator.serviceWorker.controller) dialog('Neue Fassung bereit', zu => [h('p', {}, 'Deine Notizen bleiben unverändert.'), h('div', { class: 'knoepfe' }, knopf('Jetzt neu laden', () => { S.allesSichern(); n.postMessage('uebernehmen'); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); }, 'haupt'), knopf('Später', zu))]); }); })).catch(() => {});
}
document.documentElement.dataset.bereit = '1';

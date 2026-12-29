// Sicherung, Abgleich, Einlesen, Papierkorb, Alltagstest, Impressum.
import { recs, meta, merke, stand, setzeFelder, uebernimm, uid, alleDateien, dateiSichern, letzterSchritt, allesLoeschen, allesSichern } from './speicher.js';
import * as M from './modell.js';
import * as A from './abgleich.js';
import * as MD from './markdown.js';
import { packe, entpacke, alsText } from './zip.js';
import { h, knopf, abschnitt, hinweis, frage, dialog, kopiere, ladeHerunter } from './ui.js';
import { liste } from './eintrag.js';
import { iso, vorZeit, abstand, uhrzeit } from './datum.js';
import { KONFIG } from './konfig.js';
import { ladeBeispiele, entferneBeispiele, hatBeispiele } from './beispiele.js';

const hole = id => recs.get(id), neu = () => document.dispatchEvent(new Event('neuzeichnen'));
const alleE = () => [...M.eintraege(), ...M.vorlagen()];
// ---- Sicherung: exportieren, dann aus der fertigen Datei wieder einlesen und vergleichen ----
export async function sicherung() {
  allesSichern(); const dateien = MD.alsDateien(alleE(), M.bloecke, hole), erwartet = new Map(alleE().map(e => [e.id, [e, M.bloecke(e.id)]])), da = new Map((await alleDateien()).map(d => [d.id, d])); let fehlt = 0, anh = 0;
  for (const [, bl] of erwartet.values()) for (const b of bl) if (b.art === 'datei') { const d = da.get(b.datei.id); if (d) { anh++; dateien.push({ name: `Anhänge/${MD.dateiName(b)}`, daten: new Uint8Array(d.daten) }); } else fehlt++; }
  dateien.push({ name: 'LIES MICH.txt', daten: `adiNotes-Sicherung vom ${iso()}\n\nJeder Eintrag ist eine einfache Textdatei (Markdown) und mit jedem Editor lesbar.\nObsidian kann den Ordner direkt öffnen. Die Kennungen am Zeilenende (^…) braucht nur adiNotes zum Wiedereinlesen.\n\nDiese Datei ist nicht verschlüsselt. Bewahre sie entsprechend auf.\n` });
  const blob = packe(dateien); let ok = 0;
  for (const f of await entpacke(await blob.arrayBuffer())) if (f.name.endsWith('.md')) { const p = MD.liesMd(f.name, alsText(f.daten), uid), s = erwartet.get(p.eintrag.id); if (s && MD.gleicherInhalt(p, ...s)) ok++; }
  return { blob, ok, alle: erwartet.size, anh, fehlt };
}
async function sichere() {
  const s = await sicherung(); if (s.ok !== s.alle) return dialog('Sicherung nicht in Ordnung', h('p', {}, `Beim Gegenlesen stimmten nur ${s.ok} von ${s.alle} Einträgen überein. Die Datei wurde deshalb nicht gespeichert.`));
  ladeHerunter(s.blob, `adiNotes-Sicherung ${iso()}.zip`); await merke('sicherung', { am: Date.now(), n: s.ok }); neu();
  hinweis(`Gesichert und gegengelesen: ${s.ok} von ${s.alle} Einträgen stimmen überein${s.anh ? `, ${s.anh} Anhänge` : ''}.${s.fehlt ? ` ${s.fehlt} Anhänge liegen auf einem anderen Gerät und fehlen hier.` : ''}`);
}
// ---- Einlesen --------------------------------------------------------------------------
export async function lies(files) {
  const roh = []; for (const f of files) { const b = await f.arrayBuffer(); if (/\.zip$/i.test(f.name)) { const z = await entpacke(b); for (const x of z) /\.zip$/i.test(x.name) ? roh.push(...await entpacke(x.daten.slice().buffer)) : roh.push(x); } else roh.push({ name: f.name, daten: new Uint8Array(b) }); }
  const l = [], fehler = [], anh = new Map();
  for (const f of roh) { try {
    if (/\.(md|markdown|txt)$/i.test(f.name) && !/LIES MICH\.txt$/.test(f.name)) l.push(MD.liesMd(f.name, alsText(f.daten), uid));
    else if (/\.json$/i.test(f.name)) { const j = JSON.parse(alsText(f.daten)), k = 'textContent' in j || 'listContent' in j ? MD.liesKeep(f.name, j) : null; if (k) l.push(k); }
    else if (/\.enex$/i.test(f.name)) l.push(...MD.liesEnex(alsText(f.daten)));
    else if (f.name.includes('Anhänge/')) anh.set(f.name.split('/').pop(), f.daten);
  } catch (e) { fehler.push(`${f.name}: ${e.message}`); } }
  return { l, fehler, anh };
}
// Eine noch leere Tagesnotiz legt die App von selbst an; sie darf einer gesicherten nicht im Weg stehen.
const vorhanden = id => { const e = M.eintrag(id); return e && !e.geloescht && !(e.tagesnotiz && !M.bloecke(id).length) ? e : null; };
export async function uebernehmen({ l, anh }, auch) {
  const jetzt = Date.now(), neueR = [], z = { neu: 0, ersetzt: 0 }, st = () => ({ mod: jetzt, dev: meta.geraet.id, rev: uid() });
  for (const p of l) {
    const alt = recs.get(p.eintrag.id), da = vorhanden(p.eintrag.id); if (da && (MD.gleicherInhalt(p, alt, M.bloecke(alt.id)) || (!auch && !p.eintrag.tagesnotiz) || (!auch && p.eigen))) continue;
    if (da && !p.eigen) { if (!p.eintrag.tagesnotiz || p.bloecke.every(b => recs.has(b.id))) continue; } // fremde Tagesnotiz ergänzt die vorhandene
    da ? z.ersetzt++ : z.neu++; if (!da || p.eigen) neueR.push({ ...p.eintrag, ...st() });
    const ids = new Set(p.bloecke.map(b => b.id)), ab = da && !p.eigen ? (M.bloecke(alt.id).at(-1)?.ord || 0) : 0; if (da && p.eigen) for (const b of M.bloecke(alt.id)) if (!ids.has(b.id)) neueR.push({ ...b, geloescht: jetzt, ...st() });
    for (const { neu: a, ...b } of p.bloecke) {
      if (b.art === 'aufgabe' && a) { const id = `${b.id}-a`; b.ref = id; neueR.push({ id, k: 'e', typ: 'aufgabe', titel: a.titel, status: a.fertig ? 'erledigt' : 'offen', ...(a.fertig ? { erledigtAm: p.eintrag.erstellt } : {}), ...(a.faellig ? { faellig: a.faellig } : {}), erstellt: p.eintrag.erstellt, datum: p.eintrag.datum, ...st() }); }
      if (b.art === 'datei' && anh.has(MD.dateiName(b))) await dateiSichern({ id: b.datei.id, name: b.datei.name, typ: b.datei.typ, daten: anh.get(MD.dateiName(b)).slice().buffer });
      neueR.push({ ...b, ord: b.ord + ab, ...st() });
    }
  }
  await uebernimm(neueR, [], 'Eingelesen'); return z;
}
async function einlesen(files) {
  let r; try { r = await lies(files); } catch (e) { return dialog('Nicht lesbar', h('p', {}, e.message)); }
  const da = r.l.filter(p => vorhanden(p.eintrag.id)), n = r.l.length - da.length, g = da.filter(p => !p.eigen || MD.gleicherInhalt(p, M.eintrag(p.eintrag.id), M.bloecke(p.eintrag.id))).length, a = da.length - g;
  if (!r.l.length) return dialog('Nichts gefunden', h('p', {}, 'In der Auswahl steckt keine Notiz. Lesbar sind Markdown, Textdateien, ZIP-Exporte aus Obsidian, Notion und Logseq, Google Notizen (Takeout) sowie Evernote (ENEX).'));
  dialog('Einlesen', zu => [h('p', {}, `${r.l.length} Einträge gefunden: ${n} neu, ${g} unverändert vorhanden${a > 0 ? `, ${a} weichen von hier ab` : ''}.`), r.fehler.length ? h('p', { class: 'rot' }, `${r.fehler.length} Dateien nicht lesbar: ${r.fehler.slice(0, 3).join('; ')}`) : null,
    h('div', { class: 'knoepfe' }, knopf(a > 0 ? 'Nur neue übernehmen' : 'Übernehmen', async () => { zu(); const z = await uebernehmen(r, false); hinweis(`${z.neu + z.ersetzt} Einträge übernommen.`); neu(); }, 'haupt'), a > 0 && knopf('Abweichende ersetzen', async () => { zu(); const z = await uebernehmen(r, true); hinweis(`${z.neu} neu, ${z.ersetzt} ersetzt. Die bisherigen Stände liegen im Verlauf.`); neu(); }), knopf('Abbrechen', zu))]);
}
// ---- Abgleich -----------------------------------------------------------------------------
const feld = (id, name, eig = {}) => h('label', { class: 'eig' }, h('span', {}, name), h('input', { id, autocomplete: 'off', ...eig })), wert = id => document.getElementById(id).value;
function formular(titel, text, felder, ja, f) {
  dialog(titel, zu => { const m = h('p', { class: 'rot', role: 'alert' }), b = h('button', { type: 'submit', class: 'haupt' }, ja), fm = h('form', { onsubmit: async e => { e.preventDefault(); b.disabled = true; m.textContent = ''; const t = b.textContent; b.textContent = 'Einen Moment …'; try { await f(); zu(); neu(); } catch (x) { m.textContent = x.message; } finally { b.disabled = false; b.textContent = t; } } }, [text].flat().map(t => h('p', {}, t)), felder, m, h('div', { class: 'knoepfe' }, b, knopf('Abbrechen', zu))); return fm; });
}
const pw = { type: 'password', required: true, autocomplete: 'new-password' };
const pruef = (a, b) => { const f = A.pruefePassphrase(wert(a)); if (f) throw new Error(f); if (wert(a) !== wert(b)) throw new Error('Die beiden Passphrasen sind verschieden.'); };
const einrichten = () => formular('Abgleich einrichten', ['Nur du kannst deine Notizen lesen. Darum kann sie auch niemand für dich wiederherstellen. Bewahre dein Wiederherstellungsblatt gut auf.', 'Die Passphrase verlässt dieses Gerät nicht.'], [feld('pp1', 'Passphrase', pw), feld('pp2', 'Noch einmal', pw)], 'Einrichten', async () => { pruef('pp1', 'pp2'); const r = await A.einrichten(wert('pp1')); setTimeout(() => blatt(r), 50); });
export const verbinden = code => formular('Mit vorhandenem Abgleich verbinden', 'Den Verbindungscode zeigt dein erstes Gerät unter „Zweites Gerät verbinden“. Was hier schon steht, bleibt erhalten und wird zusammengeführt.', [feld('vc', 'Verbindungscode', { required: true, autocapitalize: 'characters', value: code || '' }), feld('vp', 'Passphrase', { type: 'password', required: true })], 'Verbinden', async () => { await A.verbinden(wert('vc'), wert('vp')); hinweis(A.lage.fehler || 'Verbunden und abgeglichen.'); });
const wieder = () => formular('Mit dem Blatt wiederherstellen', 'Beide Codes stehen auf deinem Wiederherstellungsblatt. Danach gilt die neue Passphrase.', [feld('wc', 'Verbindungscode', { required: true }), feld('wn', 'Wiederherstellungscode', { required: true }), feld('w1', 'Neue Passphrase', pw), feld('w2', 'Noch einmal', pw)], 'Wiederherstellen', async () => { pruef('w1', 'w2'); await A.wiederherstellen(wert('wc'), wert('wn'), wert('w1')); hinweis(A.lage.fehler || 'Wiederhergestellt.'); });
function blatt({ code, not }) {
  const text = `adiNotes: Wiederherstellungsblatt vom ${iso().split('-').reverse().join('.')}\n\nVerbindungscode:\n${code}\n\nWiederherstellungscode:\n${not}\n\nAdresse: ${location.origin}${location.pathname}\n\nMit beiden Codes lassen sich die Notizen ohne Passphrase wieder öffnen.\nWer dieses Blatt hat, kann alles lesen. Gehen Passphrase und Blatt verloren,\nist die Kopie auf dem Server für immer unlesbar.\n`;
  const d = dialog('Dein Wiederherstellungsblatt', zu => { const ok = h('input', { type: 'checkbox', id: 'blatt-ok', onchange: () => { fertig.disabled = !ok.checked; } }), fertig = knopf('Fertig', zu, 'haupt', { disabled: true });
    return h('div', { class: 'blatt' }, h('p', {}, 'Dieses Blatt erscheint nur einmal. Drucke es aus oder bewahre die Datei an einem sicheren Ort auf, nicht in adiNotes selbst.'), h('dl', {}, h('dt', {}, 'Verbindungscode'), h('dd', {}, h('code', {}, code)), h('dt', {}, 'Wiederherstellungscode'), h('dd', {}, h('code', {}, not))), h('div', { class: 'knoepfe' }, knopf('Drucken', () => print()), knopf('Als Datei speichern', () => ladeHerunter(new Blob([text], { type: 'text/plain' }), 'adiNotes-Wiederherstellungsblatt.txt'))), h('label', { class: 'okzeile' }, ok, ' Ich habe das Blatt sicher aufbewahrt.'), fertig); });
  d.addEventListener('cancel', e => { if (!document.getElementById('blatt-ok').checked) e.preventDefault(); });
}
async function zweites() {
  const url = `${location.origin}${location.pathname}#verbinden-${meta.tresor.code}`; await import('./fremd/qrcode.js'); const q = globalThis.qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(svg.namespaceURI, 'path'); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; p.setAttribute('d', d); svg.setAttribute('viewBox', `0 0 ${n + 8} ${n + 8}`); svg.setAttribute('class', 'qr'); svg.append(p);
  dialog('Zweites Gerät verbinden', [h('p', {}, 'Scanne den Code mit der Kamera des anderen Geräts oder tippe ihn dort unter „Mit vorhandenem Abgleich verbinden“ ein. Danach wird die Passphrase verlangt.'), svg, h('p', {}, h('code', { class: 'gross' }, meta.tresor.code)), knopf('Code kopieren', () => kopiere(meta.tresor.code)), h('p', { class: 'ruhig' }, 'Auf dem iPhone bitte zuerst adiNotes zum Home-Bildschirm hinzufügen und den Code dort eintippen: Safari und die installierte App haben getrennte Speicher.')]);
}
// ---- Seite ---------------------------------------------------------------------------------
export function einstellungen() {
  const wahl = h('input', { type: 'file', multiple: true, accept: '.zip,.md,.markdown,.txt,.json,.enex', hidden: true, id: 'einlesen', onchange: () => { einlesen([...wahl.files]); wahl.value = ''; } });
  const s = (titel, f, cls) => abschnitt(cls || 'fachgruppe', () => { const k = f(); return k && [h('h2', {}, titel), k]; });
  return h('div', { class: 'seite schmal' }, h('div', { class: 'seitenkopf' }, h('h1', {}, 'Sicherung und Abgleich')),
    s('Auf diesem Gerät', () => { const n = M.eintraege().length, si = meta.sicherung, alt = !si || Date.now() - si.am > 14 * 864e5; return [
      h('p', {}, stand.fehler ? h('strong', { class: 'rot' }, stand.fehler) : `${n === 1 ? 'Ein Eintrag' : `${n} Einträge`}, ${stand.gespeichert ? `zuletzt gespeichert um ${uhrzeit(stand.gespeichert)}` : 'alles gespeichert'}.`),
      KONFIG.vorschau ? h('p', {}, 'Diese Vorschau kann keine Dateien speichern. In der veröffentlichten App entsteht hier eine ZIP-Datei mit allen Einträgen als Markdown, die sofort gegengelesen wird.') : [h('p', { class: alt && n ? 'rot' : '' }, si ? `Letzte Sicherung ${vorZeit(si.am)}, ${si.n} Einträge geprüft.` : 'Noch keine Sicherung als Datei.'),
        meta.dauerhaft === false && h('p', {}, 'Der Browser darf diesen Speicher bei Platzmangel leeren. Auf dem iPhone gilt das nach sieben Tagen ohne Besuch, solange adiNotes nicht auf dem Home-Bildschirm liegt.')],
      h('div', { class: 'knoepfe' }, KONFIG.vorschau ? knopf('Gegenprobe rechnen', async () => { const x = await sicherung(); hinweis(`Exportiert und wieder eingelesen: ${x.ok} von ${x.alle} Einträgen stimmen überein.`); }, 'haupt') : knopf('Jetzt als Markdown sichern', sichere, 'haupt'), knopf('Einlesen', () => wahl.click())), wahl,
      h('p', { class: 'ruhig' }, 'Einlesen versteht eigene Sicherungen sowie Exporte aus Obsidian, Notion, Logseq, Google Notizen und Evernote.')]; }),
    s('Abgleich zwischen Handy und Computer', () => {
      if (KONFIG.vorschau) return h('p', {}, 'Der verschlüsselte Abgleich braucht den Server und ist deshalb nur in der veröffentlichten App verfügbar.');
      if (!A.aktiv()) return [h('p', {}, 'Freiwillig und kostenlos. Verschlüsselt wird auf dem Gerät; auf dem Server liegt nur unlesbarer Text. Sichtbar bleiben dort Anzahl, ungefähre Größe und Zeitpunkt der Pakete.'), h('div', { class: 'knoepfe' }, knopf('Abgleich einrichten', einrichten, 'haupt'), knopf('Mit vorhandenem Abgleich verbinden', () => verbinden()), knopf('Mit dem Blatt wiederherstellen', wieder))];
      const l = A.lage, o = A.ausstehend().length, gb = h('p', { class: 'ruhig' }); A.belegung().then(b => { gb.textContent = `Belegt auf dem Server: ${(b.bytes / 1e6).toFixed(1).replace('.', ',')} von ${b.platz / 1e6} MB.`; }).catch(() => {});
      return [h('p', { id: 'abgleichstand' }, l.pause ? `Pausiert: ${l.pause.text} Weiter geht es von selbst, spätestens um ${uhrzeit(l.pause.bis)} Uhr. ` : l.fehler ? `${l.fehler} ` : '', meta.abgeglichen ? `Zuletzt abgeglichen ${vorZeit(meta.abgeglichen)}. ` : 'Noch nie abgeglichen. ', o ? `${o} Änderungen warten.` : 'Nichts wartet.'), l.zuGross ? h('p', { class: 'rot' }, `${l.zuGross} Einträge sind für den Abgleich zu groß und bleiben auf diesem Gerät.`) : null, gb,
        h('div', { class: 'knoepfe' }, knopf('Jetzt abgleichen', () => A.jetzt(), 'haupt'), knopf('Zweites Gerät verbinden', zweites), knopf('Neues Wiederherstellungsblatt', () => formular('Neues Blatt', 'Das bisherige Blatt wird damit ungültig. Wenn du möchtest, lege zugleich eine neue Passphrase fest.', [feld('np', 'Bisherige Passphrase', { type: 'password', required: true }), feld('nn', 'Neue Passphrase, falls gewünscht', { type: 'password' })], 'Erstellen', async () => { const f = wert('nn') && A.pruefePassphrase(wert('nn')); if (f) throw new Error(f); const r = await A.neuesBlatt(wert('np'), wert('nn')); setTimeout(() => blatt(r), 50); })), knopf('Abgleich beenden', async () => { if (await frage('Abgleich beenden?', 'Die Notizen auf diesem Gerät bleiben. Andere Geräte gleichen weiter ab.', 'Beenden')) { await A.trennen(false); neu(); } }), knopf('Serverkopie löschen', async () => { if (await frage('Serverkopie löschen?', 'Alle verschlüsselten Daten auf dem Server werden entfernt, für alle deine Geräte. Die Notizen auf den Geräten bleiben.', 'Löschen', true)) try { await A.trennen(true); neu(); } catch (e) { hinweis(e.message); } }, 'gefahr'))]; }),
    abschnitt('fachgruppe', () => [h('h2', {}, 'Name dieses Geräts'), h('input', { class: 'feld', id: 'geraetename', 'aria-label': 'Name dieses Geräts', value: meta.geraet.name, onchange: e => merke('geraet', { ...meta.geraet, name: e.target.value.trim() || 'Gerät' }) })]),
    s('Erinnerungen', () => { const l = M.offen().filter(a => a.faellig); return [h('p', {}, 'Solange adiNotes geöffnet ist, meldet es fällige Aufgaben mit Uhrzeit. Bei geschlossener App kann eine Web-App ohne fremden Benachrichtigungsdienst nicht erinnern. Zuverlässig ist der Weg über deinen Kalender.'), KONFIG.vorschau ? null : h('div', { class: 'knoepfe' }, 'Notification' in window && Notification.permission === 'default' && knopf('Meldungen erlauben', async () => { await Notification.requestPermission(); neu(); }), l.length ? knopf(`${l.length} Fälligkeiten für den Kalender`, () => ladeHerunter(new Blob([kalenderdatei(l)], { type: 'text/calendar' }), 'adiNotes-Aufgaben.ics')) : null)]; }),
    s('Alltagstest', alltagstest),
    s('Papierkorb', () => { const l = M.papierkorb().filter(e => e.titel || M.bloecke(e.id).length); return l.length ? [h('p', { class: 'ruhig' }, 'Nach 30 Tagen wird der Inhalt endgültig entfernt.'), h('ul', { class: 'verlauf' }, l.slice(0, 50).map(e => h('li', {}, h('span', {}, `${M.titelVon(e)} (${M.typName(e)})`), knopf('Wiederherstellen', () => { setzeFelder(e.id, { geloescht: undefined }); hinweis('Wieder da.', letzterSchritt()); }, 'klein'))))] : h('p', { class: 'ruhig' }, 'Leer.'); }),
    s('Beispieldaten', () => hatBeispiele() ? [h('p', {}, 'Alle Beispiele tragen den Tag #beispiel und lassen sich in einem Schritt entfernen. Eigene Einträge bleiben.'), knopf('Beispieldaten entfernen', () => { entferneBeispiele(); hinweis('Beispieldaten entfernt.', letzterSchritt()); })] : [h('p', {}, 'Zum Ausprobieren, gekennzeichnet mit #beispiel.'), knopf('Beispieldaten laden', () => { ladeBeispiele(); hinweis('Beispieldaten geladen.', letzterSchritt()); })]),
    KONFIG.vorschau ? null : s('Alles von diesem Gerät löschen', () => knopf('Lokale Daten löschen', async () => { if (await frage('Wirklich alles löschen?', `${M.eintraege().length} Einträge und alle Anhänge verschwinden von diesem Gerät.${A.aktiv() ? ' Die verschlüsselte Kopie auf dem Server bleibt.' : ' Es gibt keine Kopie auf dem Server.'}`, 'Alles löschen', true)) { await allesLoeschen(); location.reload(); } }, 'gefahr')));
}
export function kalenderdatei(l) {
  const f = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), umbruch = z => { const a = [...z]; let aus = '', n = 0; for (const c of a) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { aus += '\r\n '; n = 1; } aus += c; n += b; } return aus; }, jetzt = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const naechsterTag = d => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + 1); return iso(x).replace(/-/g, ''); };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//adiutor//adiNotes//DE', ...l.flatMap(a => { const d = a.faellig.replace(/-/g, ''); return ['BEGIN:VEVENT', `UID:${a.id}@adinotes`, `DTSTAMP:${jetzt}`, ...(a.zeit ? [`DTSTART:${d}T${a.zeit.replace(':', '')}00`, 'DURATION:PT30M'] : [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${naechsterTag(a.faellig)}`]), ...(a.wdh ? [`RRULE:FREQ=${{ tag: 'DAILY', woche: 'WEEKLY', monat: 'MONTHLY', jahr: 'YEARLY' }[a.wdh.einheit]};INTERVAL=${a.wdh.n}`] : []), umbruch(`SUMMARY:${f(M.titelVon(a))}`), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:adiNotes', `TRIGGER:${a.zeit ? '-PT15M' : 'PT9H'}`, 'END:VALARM', 'END:VEVENT']; }), 'END:VCALENDAR', ''].join('\r\n');
}
/** Misst die Erfolgskriterien aus dem Prototyp-Plan, nur auf diesem Gerät. */
function alltagstest() {
  const t = meta.tage || [], ms = (meta.erfassungen || []).map(x => x.ms).filter(x => x > 0).sort((a, b) => a - b), v = Object.entries(meta.vorschlaege || {}), med = ms.length ? ms[Math.floor(ms.length / 2)] / 1000 : null, unter = ms.filter(x => x < 1e4).length;
  const r = (a, b, gut) => h('tr', {}, h('th', { scope: 'row' }, a), h('td', { class: gut === false ? 'rot' : '' }, b));
  return [h('p', {}, 'Zählt nur auf diesem Gerät mit und wird nirgends hingeschickt. Der Plan verlangt nach zwei Wochen ein ehrliches Urteil.'), h('table', {}, h('tbody', {}, r('Benutzt an', t.length ? `${t.length} von ${abstand(t[0], iso()) + 1} Tagen` : 'noch keinem Tag'), r('Erfassen dauert im Mittel', med == null ? 'noch nichts erfasst' : `${med.toFixed(1).replace('.', ',')} Sekunden`, med == null ? undefined : med < 10), ms.length ? r('Unter zehn Sekunden', `${unter} von ${ms.length}`) : null, v.length ? v.map(([a, z]) => r(`Vorschlag „${a}“`, `${z.ja} von ${z.ja + z.nein} angenommen`, z.ja + z.nein < 8 || z.ja / (z.ja + z.nein) >= .4)) : r('Vorschläge', 'noch keine beantwortet')))];
}
export function impressum() {
  const i = KONFIG.impressum, z = (n, w) => [h('dt', {}, n), h('dd', { class: w ? '' : 'rot' }, w || 'noch nicht eingetragen')];
  return h('div', { class: 'seite schmal' }, h('h1', {}, 'Impressum und Projektinfo'), Object.values(i).some(Boolean) ? [h('h2', {}, 'Verantwortlich'), h('dl', { class: 'imp' }, z('Name', i.name), z('Anschrift', i.anschrift), z('E-Mail', i.email))] : null, h('h2', {}, 'Projekt'), h('p', {}, 'adiNotes gehört zur adi-Reihe unter adiutor, einem privaten Projekt unter der Dachmarke Parvus Media Group. Nichts Kommerzielles, kein Abo, kein Zahlungsprofil.'), h('h2', {}, 'Deine Daten'),
    h('p', {}, 'Notizen liegen im Speicher dieses Browsers. adiNotes misst nichts für andere, bindet keine fremden Dienste ein und setzt keine Cookies. Nur wenn du den Abgleich einrichtest, gehen verschlüsselte Pakete an Cloudflare; dort fallen technisch bedingt Verbindungsdaten wie die IP-Adresse an.'), h('h2', {}, 'Stand'), h('p', {}, `Fassung ${KONFIG.version} vom ${KONFIG.stand.split('-').reverse().join('.')}. QR-Codes erzeugt qrcode-generator von Kazuhiko Arase (MIT-Lizenz).`));
}


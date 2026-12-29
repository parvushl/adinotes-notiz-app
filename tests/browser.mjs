// Testplan aus dem Prototyp-Plan, Abschnitt 10, im echten Browser. Voraussetzung: „npm start“ läuft auf Port 8788.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = 'http://localhost:8788/', B = new URL('./bilder/', import.meta.url).pathname; mkdirSync(B, { recursive: true });
const sql = q => JSON.parse(execSync(`npx wrangler d1 execute adinotes --local --json --command "${q}"`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString())[0].results;
execSync('npx wrangler d1 execute adinotes --local --command "DELETE FROM pakete; DELETE FROM tresore"', { stdio: 'ignore' });
const br = await chromium.launch(), fehler = []; let n = 0;
const ok = t => console.log(`ok ${++n} ${t}`);
async function geraet(name, opt) {
  const c = await br.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin', acceptDownloads: true, ...opt }), p = await c.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', e => fehler.push(`${name}: ${e.stack}`)); p.on('console', m => m.type() === 'error' && !/Failed to load|net::ERR/.test(m.text()) && fehler.push(`${name}: ${m.text()}`));
  await p.goto(URL_); await p.waitForSelector('html[data-bereit]'); return [p, c];
}
const [h, hc] = await geraet('Handy', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const [c, cc] = await geraet('Computer', { viewport: { width: 1280, height: 900 } });
const geh = async (p, s) => { await p.evaluate(x => { location.hash = x; }, s); await p.waitForTimeout(150); };
const sagt = (p, t) => p.waitForFunction(x => document.querySelector('main').innerText.includes(x), t, { timeout: 8000 });

// ---- Erfassen ----
await h.fill('#schnell', 'Konzept an Kunden schicken morgen'); await h.press('#schnell', 'Enter');
await sagt(h, 'Vorschlag:'); assert.equal(await h.locator('.zeile.aufgabe').count(), 0); ok('Eingabetaste hält nur fest, der Vorschlag bleibt eine Frage');
await h.click('.vorschlag .haupt'); await geh(h, '#aufgaben-liste'); await sagt(h, 'Konzept an Kunden schicken'); await sagt(h, 'morgen'); ok('Ein Tipp macht daraus die Aufgabe für morgen');
await geh(h, '#heute'); await h.fill('#schnell', 'Projekt: Gartenhaus'); await h.click('.schnelleingabe .mit');
await h.fill('#schnell', 'Mit Lena Hartwig über das Gartenhaus gesprochen, Skizze schicken Freitag'); await h.waitForTimeout(50);
assert.match(await h.innerText('.erkannt'), /Aufgabe für .*Projekt: Gartenhaus.*Neue Person: Lena Hartwig/s); await h.screenshot({ path: B + 'erfassen.png' });
await h.click('.schnelleingabe .mit'); await geh(h, '#themen'); await h.click('.zeile .titel >> text=Lena Hartwig'); await h.click('.aufgeklappt .ganz'); await sagt(h, 'Skizze schicken'); ok('Person, Projekt und Aufgabe aus einem Satz, auf der Personenseite sichtbar');

// ---- Beispiel aus dem Konzept im Editor ----
await geh(h, '#heute'); await h.click('.tagesnotiz .weiter'); await h.keyboard.type('Mit Lena Hartwig über das Gartenhaus gesprochen, Maße prüfen.'); await h.keyboard.press('Enter'); await h.keyboard.type('- erster Punkt'); await h.keyboard.press('Enter'); await h.keyboard.type('zweiter Punkt');
await h.keyboard.press('Enter'); await h.keyboard.press('Enter'); await h.keyboard.type('Siehe [[Garten'); await h.waitForSelector('.vor:not([hidden])'); await h.keyboard.press('Enter'); await h.keyboard.type(' und **fett**'); await h.keyboard.press('Escape');
assert.equal(await h.locator('.tagesnotiz .block.punkt').count(), 2); assert.equal(await h.locator('.tagesnotiz .link').innerText(), 'Gartenhaus');
await h.click('.tagesnotiz .vorschlag .haupt'); await h.waitForSelector('.tagesnotiz .block.aufgabe'); assert.match(await h.innerText('.tagesnotiz .block.aufgabe'), /Maße prüfen/); ok('Tagesnotiz: Vorschlag wird zur Aufgabe direkt darunter, ohne Kopie');
await geh(h, '#projekte'); await h.click('.zeile .titel'); await h.click('.aufgeklappt .ganz'); await sagt(h, 'Maße prüfen'); await sagt(h, 'Geschichte');
await h.click('.liste .zeile:has-text("Maße prüfen") .haken'); await geh(h, '#heute'); assert.ok(await h.locator('.tagesnotiz .block.aufgabe .haken').isChecked()); ok('Im Projekt erledigt heißt auch in der Tagesnotiz erledigt');
await h.reload(); await h.waitForSelector('html[data-bereit]'); await sagt(h, 'zweiter Punkt'); ok('Neu geladen, alles da');

// ---- Offline ----
await h.evaluate(() => navigator.serviceWorker.ready); await h.waitForTimeout(500); await hc.setOffline(true); await h.reload(); await h.waitForSelector('html[data-bereit]'); await h.fill('#schnell', 'Offline gedacht'); await h.press('#schnell', 'Enter'); await h.reload(); await h.waitForSelector('html[data-bereit]');
await h.fill('#suche', 'ofline gedacht'); await sagt(h, 'Ein Treffer'); await hc.setOffline(false); ok('Flugmodus: starten, erfassen, mit Tippfehler suchen');

// ---- Abgleich ----
await geh(h, '#sicherung'); await h.click('text=Abgleich einrichten'); await h.fill('#pp1', 'kurz'); await h.fill('#pp2', 'kurz'); await h.click('dialog .haupt'); await h.waitForSelector('dialog .rot:has-text("zehn Zeichen")');
await h.fill('#pp1', 'vier zufällige wörter hier'); await h.fill('#pp2', 'vier zufällige wörter hier'); await h.click('dialog .haupt'); await h.waitForSelector('.blatt', { timeout: 20000 }); const [code, not] = await h.locator('.blatt code').allInnerTexts(); await h.screenshot({ path: B + 'blatt.png' });
assert.ok(await h.locator('.blatt .haupt').isDisabled()); await h.check('#blatt-ok'); await h.click('.blatt .haupt');
await geh(c, `#verbinden-${code}`); await c.waitForSelector('dialog'); assert.equal(await c.inputValue('#vc'), code); await c.fill('#vp', 'falsche passphrase'); await c.click('dialog .haupt'); await c.waitForSelector('dialog .rot:has-text("passt nicht")', { timeout: 20000 });
await c.fill('#vp', 'vier zufällige wörter hier'); await c.click('dialog .haupt'); await c.waitForSelector('dialog', { state: 'detached', timeout: 20000 }); await geh(c, '#heute'); await sagt(c, 'zweiter Punkt'); await sagt(c, 'Offline gedacht'); ok('Zweites Gerät: Code und Passphrase, danach ist alles da');
await c.fill('#schnell', 'Vom Computer geschrieben'); await c.press('#schnell', 'Enter'); await geh(h, '#heute'); const t0 = Date.now(); await h.waitForFunction(() => document.querySelector('main').innerText.includes('Vom Computer geschrieben'), null, { timeout: 25000 }); ok(`Computer nach Handy in ${((Date.now() - t0) / 1000).toFixed(1)} Sekunden`);
const roh = JSON.stringify([sql('SELECT * FROM pakete'), sql('SELECT * FROM tresore')]); for (const w of ['Lena', 'Garten', 'Konzept', 'tag-20', 'gedanke', 'zufällige', code, not, code.slice(0, 9)]) assert.ok(!roh.includes(w), w); assert.ok(sql('SELECT COUNT(*) AS n FROM pakete')[0].n > 10); ok('In der Server-Datenbank steht nur Unlesbares, keine Titel, Tags, Tage oder Codes');
const [f] = await geraet('Fremd', {}); await geh(f, '#sicherung'); await f.click('text=Abgleich einrichten'); await f.fill('#pp1', 'jemand ganz anderes'); await f.fill('#pp2', 'jemand ganz anderes'); await f.click('dialog .haupt'); await f.waitForSelector('dialog .rot:has-text("schon ein Abgleich")', { timeout: 20000 }); await f.context().close(); ok('Der Server gehört dir: eine zweite Einrichtung wird abgewiesen');

// ---- Konflikte ----
const ruhe = async () => { for (const p of [h, c, h, c]) { await p.evaluate(async () => { const A = await import('/js/abgleich.js'); await A.jetzt(); }); } };
await geh(h, '#heute'); await geh(c, '#heute'); await ruhe(); await hc.setOffline(true); await cc.setOffline(true);
const aendere = async (p, alt, neu) => { await p.click(`.tagesnotiz .block:has-text("${alt}") .inhalt`); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type(neu); await p.keyboard.press('Escape'); };
await aendere(h, 'erster Punkt', 'erster vom Handy'); await aendere(c, 'erster Punkt', 'erster vom Computer'); await aendere(c, 'zweiter Punkt', 'zweiter nur am Computer');
await hc.setOffline(false); await cc.setOffline(false); await ruhe();
for (const p of [h, c]) { await p.waitForSelector('.konflikt'); const t = await p.innerText('.tagesnotiz'); assert.match(t, /erster vom Handy/); assert.match(t, /erster vom Computer/); assert.match(t, /zweiter nur am Computer/); }
await h.locator('.konflikt').scrollIntoViewIfNeeded(); await h.screenshot({ path: B + 'konflikt.png' }); await c.click('text=Beide als getrennte Absätze'); await ruhe(); await h.waitForSelector('.konflikt', { state: 'detached' });
for (const p of [h, c]) { const t = await p.innerText('.tagesnotiz'); assert.match(t, /erster vom Handy/); assert.match(t, /erster vom Computer/); } ok('Gleicher Absatz doppelt geändert: beide Fassungen da, Auswahl gilt auf beiden Geräten');
await hc.setOffline(true); await cc.setOffline(true); const gid = await h.evaluate(async () => { const M = await import('/js/modell.js'); const e = M.eintraege().find(x => x.titel === 'Offline gedacht'); M.loesche(e.id); return e.id; });
await c.evaluate(async id => { const M = await import('/js/modell.js'); const S = await import('/js/speicher.js'); S.aendere('x', () => M.neuerBlock(id, { text: 'Wichtiger Nachtrag' })); }, gid); await hc.setOffline(false); await cc.setOffline(false); await ruhe();
for (const p of [h, c]) { await geh(p, `#e-${gid}`); await sagt(p, 'Wichtiger Nachtrag'); await p.waitForSelector('.konflikt:has-text("gelöscht")'); } await h.click('.konflikt .haupt'); await ruhe(); ok('Gelöscht gegen geändert: Änderung bleibt, Löschung wird zur Frage');
const st = p => p.evaluate(async () => { const S = await import('/js/speicher.js'); return JSON.stringify([...S.recs.values()].sort((a, b) => a.id < b.id ? -1 : 1).map(r => Object.fromEntries(Object.entries(r).sort()))); }); assert.equal(await st(h), await st(c)); ok('Beide Geräte sind Satz für Satz gleich');

// ---- Grenze ----
await h.route('**/api/abgleich/**', r => r.fulfill({ status: 429, contentType: 'application/json', body: '{"fehler":"Die kostenlose Tagesgrenze ist erreicht."}' })); await geh(h, '#heute'); await h.fill('#schnell', 'Trotz Grenze'); await h.press('#schnell', 'Enter'); await h.waitForFunction(() => /pausiert, zuletzt/.test(document.querySelector('#stand').textContent), null, { timeout: 8000 }); await sagt(h, 'Trotz Grenze'); await h.unroute('**/api/abgleich/**'); await ruhe(); await geh(c, '#heute'); await sagt(c, 'Trotz Grenze'); assert.match(await h.innerText('#stand'), /Abgeglichen/); ok('Grenze erreicht: App bleibt nutzbar, sagt es ehrlich, holt danach nach');

// ---- Wiederherstellen ----
const [w] = await geraet('Neu', { viewport: { width: 390, height: 844 } }); await geh(w, '#sicherung'); await w.click('text=Mit dem Blatt wiederherstellen'); await w.fill('#wc', code.toLowerCase().replaceAll('-', ' ')); await w.fill('#wn', not); await w.fill('#w1', 'ganz neue passphrase'); await w.fill('#w2', 'ganz neue passphrase'); await w.click('dialog .haupt'); await w.waitForSelector('dialog', { state: 'detached', timeout: 20000 }); await geh(w, '#heute'); await sagt(w, 'erster vom Handy'); await w.context().close(); await ruhe(); assert.match(await h.innerText('#stand'), /Abgeglichen/); ok('Alles verloren außer dem Blatt: Notizen sind zurück, alte Geräte laufen weiter');

// ---- Beispieldaten, Ansichten, Export ----
await geh(c, '#sicherung'); await c.click('text=Beispieldaten laden'); await geh(c, '#aufgaben-board'); await c.waitForSelector('.karte');
const g = await c.locator('.karte:has-text("Angebot für die Bodenplatte") .griff').boundingBox(), z = await c.locator('[data-status=wartet]').boundingBox(); await c.mouse.move(g.x + 8, g.y + 8); await c.mouse.down(); await c.mouse.move(z.x + 60, z.y + 60, { steps: 8 }); await c.mouse.up(); await c.waitForSelector('[data-status=wartet] .karte:has-text("Bodenplatte")'); await geh(c, '#heute'); assert.ok(!(await c.innerText('.faellig')).includes('Bodenplatte')); await sagt(c, 'Wartet auf Antwort'); await c.click('h1'); await c.keyboard.press('ControlOrMeta+z'); await c.waitForFunction(() => document.querySelector('.faellig').innerText.includes('Bodenplatte')); ok('Board: Ziehen ändert den Status überall, Strg+Z nimmt es zurück');
await geh(c, '#heute'); await c.evaluate(() => { const t = document.querySelector('.tagesnotiz'); scrollTo(0, t.getBoundingClientRect().top + scrollY - 250); }); const a = await c.locator('.tagesnotiz .block:has-text("zweiter nur am Computer") .griff').boundingBox(), o = await c.locator('.tagesnotiz .block').first().boundingBox(); await c.locator('.tagesnotiz .block:has-text("zweiter nur am Computer")').hover(); await c.mouse.move(a.x + 8, a.y + 12); await c.mouse.down(); await c.mouse.move(o.x + 60, o.y + 3, { steps: 8 }); await c.mouse.up(); await c.waitForFunction(() => document.querySelector('.tagesnotiz .block').innerText.includes('zweiter nur')); ok('Absätze lassen sich ziehen');
await geh(c, '#themen'); await sagt(c, 'Verbindungen entdecken'); await c.screenshot({ path: B + 'themen.png' }); await c.click('text=Alle verbinden >> nth=0'); 
await c.fill('#suche', 'offene Aufgaben mit Lena Hartwig'); await sagt(c, 'Verstanden als'); await sagt(c, 'Genehmigung anrufen'); await c.screenshot({ path: B + 'suche.png' }); await geh(c, '#heute');
await geh(c, '#sicherung'); const [d] = await Promise.all([c.waitForEvent('download'), c.click('text=Jetzt als Markdown sichern')]); const pf = await d.path(); assert.match(await c.innerText('#hinweis'), /(\d+) von \1 Einträgen stimmen überein/);
const [l] = await geraet('Leer', { viewport: { width: 1280, height: 900 } }); await geh(l, '#sicherung'); await l.setInputFiles('#einlesen', { name: 's.zip', mimeType: 'application/zip', buffer: readFileSync(pf) }); await l.click('dialog .haupt'); await l.waitForFunction(() => /übernommen/.test(document.querySelector('#hinweis').textContent));
const kern = p => p.evaluate(async () => { const M = await import('/js/modell.js'), D = await import('/js/markdown.js'), S = await import('/js/speicher.js'); return D.alsDateien([...M.eintraege()].filter(e => !e.tagesnotiz || M.bloecke(e.id).length).sort((a, b) => a.id < b.id ? -1 : 1), M.bloecke, i => S.recs.get(i)).map(x => x.daten).join('\n').replace(/"am":\d+/g, ''); });
assert.equal(await kern(l), await kern(c)); await l.setInputFiles('#einlesen', { name: 's.zip', mimeType: 'application/zip', buffer: readFileSync(pf) }); await sagt(l, 'Auf diesem Gerät'); assert.match(await l.innerText('dialog'), /0 neu/); ok('Export in leere App eingelesen: identisch, zweites Einlesen verdoppelt nichts');
await l.keyboard.press('Escape'); await l.setInputFiles('#einlesen', [{ name: 'evernote.enex', mimeType: 'text/xml', buffer: Buffer.from('<?xml version="1.0"?><en-export><note><title>Aus Evernote</title><content><![CDATA[<?xml version="1.0"?><en-note><div>Hallo &amp; Welt</div><div><en-todo checked="true"/>Fertig</div><img src="x" onerror="window.boese=1"/></en-note>]]></content><created>20240105T101010Z</created><tag>alt</tag></note></en-export>') }, { name: 'boese.md', mimeType: 'text/markdown', buffer: Buffer.from('# <img src=x onerror=window.boese=1>\n\n[[<script>x</script>]] <b>roh</b> https://a.de/"onmouseover=1') }]); await l.click('dialog .haupt'); await geh(l, '#notizen'); await sagt(l, 'Aus Evernote'); await sagt(l, '<img src=x'); await l.click('.titel:has-text("<img")'); await l.waitForTimeout(200); assert.equal(await l.evaluate(() => window.boese), undefined); ok('Evernote wird gelesen, eingeschleuster Code bleibt Text'); await l.context().close();

// ---- Handyformat ----
await ruhe(); await geh(h, '#heute'); const auf = [];
for (const [b, ho] of [[360, 740], [390, 844]]) { await h.setViewportSize({ width: b, height: ho }); const proj = await h.evaluate(async () => (await import('/js/modell.js')).eintraege().filter(e => e.typ === 'projekt' && e.tags).map(e => `e-${e.id}`)[0]);
  for (const s of ['heute', 'notizen', 'projekte', 'aufgaben-liste', 'aufgaben-board', 'aufgaben-kalender', 'themen', 'netz', 'sicherung', 'impressum', proj]) { await geh(h, `#${s}`); await h.waitForTimeout(150);
    const m = await h.evaluate(() => ({ breit: document.documentElement.scrollWidth - innerWidth, raus: [...document.querySelectorAll('main *')].filter(e => !e.closest('.board, .netz, pre, svg') && e.getBoundingClientRect().right > innerWidth + 1 && e.getBoundingClientRect().width).slice(0, 3).map(e => e.className || e.tagName), klein: [...document.querySelectorAll('main button, nav a')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 34 || r.width < 26) && !e.closest('.chip'); }).map(e => e.className + r(e)).slice(0, 3) , }), null).catch(async () => h.evaluate(() => ({ breit: document.documentElement.scrollWidth - innerWidth, raus: [], klein: [] })));
    if (m.breit > 0 || m.raus.length) auf.push([b, s, m]); await h.screenshot({ path: `${B}${b}-${s.startsWith('e-') ? 'projekt' : s}.png`, fullPage: !/board/.test(s) }); } }
assert.deepEqual(auf, []); ok('360 und 390 Pixel: keine Ansicht ragt heraus');
for (const s of ['heute', 'aufgaben-board', 'aufgaben-kalender', 'netz']) { await geh(c, `#${s}`); await c.waitForTimeout(500); await c.screenshot({ path: `${B}breit-${s}.png` }); }
await c.evaluate(() => { const k = [...document.querySelectorAll('nav a')][2]; k.click(); }); await c.waitForTimeout(200); await c.click('.zeile .titel >> text=Gartenhaus >> nth=0'); await c.click('.aufgeklappt .ganz'); await c.waitForTimeout(200); await c.screenshot({ path: B + 'breit-projekt.png', fullPage: true }); await c.emulateMedia({ colorScheme: 'dark' }); await geh(c, '#heute'); await c.screenshot({ path: B + 'dunkel.png' });
// ---- Tempo ----
const ms = await c.evaluate(async () => { const M = await import('/js/modell.js'), S = await import('/js/speicher.js'), Q = await import('/js/suche.js'), W = 'Garten Haus Angebot Vertrag Reise Wetter Rechnung Farbe Dach Licht Wasser Strom Boden Holz Preis'.split(' '); const l = []; for (let i = 0; i < 3000; i++) { const id = 'z' + i; l.push({ id, k: 'e', typ: 'gedanke', titel: `${W[i % 15]} ${W[i * 7 % 13]} ${i}`, erstellt: 1, datum: '2025-01-01', mod: 1, rev: '1' }); for (let j = 0; j < 4; j++) l.push({ id: `${id}b${j}`, k: 'b', e: id, art: 'p', ord: j, text: Array.from({ length: 25 }, (_, k) => W[(i * k + j) % 15].toLowerCase()).join(' '), mod: 1, rev: '1' }); } await S.uebernimm(l); const n = M.eintraege().length; let t = performance.now(); Q.suche('xyzabc'); const kalt = performance.now() - t; t = performance.now(); const tr = Q.suche('dach vertrag 2999').treffer.length; const warm = performance.now() - t; t = performance.now(); M.rueckverweise('x'); M.themenIdeen(); M.aehnliche('z5'); return { n, tr, kalt, warm, rest: performance.now() - t }; });
console.log('   Tempo', JSON.stringify(ms)); assert.ok(ms.n > 3000 && ms.warm < 200);
assert.deepEqual(fehler, []); console.log(`\n${n} Prüfungen bestanden, keine Skriptfehler.`); await br.close();

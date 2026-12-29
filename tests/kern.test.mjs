import test from 'node:test';
import assert from 'node:assert/strict';
import { erkenne, findeDatum } from '../app/js/erkennung.js';
import { naechste } from '../app/js/datum.js';
import * as S from '../app/js/speicher.js';
import * as M from '../app/js/modell.js';
import { suche, fastGleich } from '../app/js/suche.js';
import { fuehreZusammen } from '../app/js/zusammenfuehren.js';
import * as MD from '../app/js/markdown.js';
import * as K from '../app/js/krypto.js';
import { packe, entpacke, alsText } from '../app/js/zip.js';
import { iso, plus } from '../app/js/datum.js';

const DI = '2026-12-29'; // ein Dienstag
await S.oeffne();

test('Fälligkeiten werden erkannt', () => {
  const f = (t, soll, mehr = {}) => { const d = findeDatum(t, DI); assert.equal(d?.faellig, soll, t); for (const k in mehr) assert.deepEqual(d[k], mehr[k], t); };
  f('Konzept an Kunden schicken morgen', '2026-12-30');
  f('Rechnung zahlen übermorgen', '2026-12-31');
  f('Anna anrufen Freitag', '2027-01-01');
  f('bis Dienstag abgeben', '2027-01-05');
  f('Montag in einer Woche', '2027-01-11');
  f('in drei Tagen prüfen', '2027-01-01');
  f('in 2 Wochen', '2027-01-12');
  f('Steuer am 12.3. abgeben', '2027-03-12');
  f('Steuer am 12.03.2028', '2028-03-12');
  f('am 5. Januar', '2027-01-05');
  f('bis Ende des Monats', '2026-12-31');
  f('nächste Woche', '2027-01-04');
  f('Zahnarzt Freitag um 14 Uhr', '2027-01-01', { zeit: '14:00' });
  f('Treffen morgen 9:30', '2026-12-30', { zeit: '09:30' });
  f('Müll rausbringen jeden Montag', '2027-01-04', { wdh: { einheit: 'woche', n: 1 } });
  f('alle zwei Wochen gießen', DI, { wdh: { einheit: 'woche', n: 2 } });
  f('am 29.2.', '2028-02-29');
  for (const t of ['Guten Morgen', 'am Morgen war Nebel', 'letzten Freitag', 'Version 1.2 ist fertig', 'am 31.2.2027', 'Preis 12.50 Euro']) assert.equal(findeDatum(t, DI), null, t);
});
test('Aufgaben werden vorgeschlagen, Erlebtes nicht', () => {
  const a = t => erkenne(t, [], DI)?.aufgabe;
  assert.deepEqual({ ...a('Konzept an Kunden schicken morgen') }, { titel: 'Konzept an Kunden schicken', faellig: '2026-12-30', zeit: undefined, wdh: undefined, ganz: true });
  assert.equal(a('Zahnarzt Freitag 14 Uhr').titel, 'Zahnarzt');
  assert.equal(a('todo: Reifen').titel, 'Reifen');
  assert.equal(a('ich muss noch zur Bank').ganz, true);
  const b = a('Mit dem Kunden über adiNotes gesprochen, Konzept schicken.');
  assert.equal(b.titel, 'Konzept schicken'); assert.equal(b.ganz, false);
  for (const t of ['Gestern mit Anna telefoniert', 'Schöner Tag am Meer', 'Wir haben das Konzept verschickt', 'Morgen ist auch noch ein Tag', 'Kochen']) assert.ok(!a(t), t);
});
test('Personen und Projekte werden vorgeschlagen', () => {
  assert.equal(erkenne('Heute mit Anna Müller gesprochen', [], DI).personNeu, 'Anna Müller');
  assert.equal(erkenne('Lena anrufen', [], DI).personNeu, 'Lena');
  assert.ok(!erkenne('Mit Kunden gesprochen', [], DI)?.personNeu);
  assert.equal(erkenne('Projekt: Gartenhaus', [], DI).projektNeu, 'Gartenhaus');
});
test('Wiederholung rechnet vom Anfang, Monatsletzter bleibt', () => {
  assert.equal(naechste('2026-01-31', { einheit: 'monat', n: 1 }, '2026-02-10'), '2026-02-28');
  assert.equal(naechste('2026-12-01', { einheit: 'woche', n: 1 }, DI), '2027-01-05');
});

test('Beispiel aus dem Konzept: einmal schreiben, überall sichtbar', () => {
  const p = M.neu('projekt', 'adiNotes'), k = M.neu('thema', 'Karin Voss', { art: 'Person' }), t = M.tagesnotiz();
  let b; S.aendere('x', () => { b = M.neuerBlock(t.id, { text: 'Mit Karin Voss über adiNotes gesprochen, Konzept schicken.' }); });
  assert.equal(M.unverbunden(p).length, 1);
  M.wendeAnBlock(b, erkenne(S.recs.get(b).text, M.ziele()));
  const a = M.aufgaben()[0];
  assert.equal(a.titel, 'Konzept schicken'); assert.equal(a.projekt, p.id);
  assert.equal(S.recs.get(b).text, 'Mit [[Karin Voss]] über [[adiNotes]] gesprochen, Konzept schicken.');
  assert.deepEqual(M.rueckverweise(k.id).map(x => x.e.id).sort(), [a.id, t.id].sort());
  assert.equal(M.unverbunden(p).length, 0);
  M.setzeStatus(a.id, 'erledigt');
  assert.equal(M.cockpit().erledigt.length, 1); assert.equal(M.offen().length, 0);
  assert.equal(M.geschichte(p.id).filter(x => x.was === 'erledigt').length, 1);
  // Umbenennen zerreißt keine Verbindung
  M.benenne(k.id, 'Karin Voss-Lang');
  assert.equal(M.finde('Karin Voss').id, k.id); assert.equal(M.rueckverweise(k.id).length, 2);
  // Alles zurück
  for (let i = 0; i < 3; i++) S.zurueck();
  assert.equal(M.aufgaben().length, 0); assert.equal(S.recs.get(b).text, 'Mit Karin Voss über adiNotes gesprochen, Konzept schicken.');
});
test('Rückwirkend verbinden, auch mit Genitiv', () => {
  const g = M.neu('gedanke', 'Kosten für Kapstadts Flüge'), z = M.neu('thema', 'Kapstadt', { art: 'Ort' });
  const u = M.unverbunden(z); assert.equal(u.length, 1); M.verbinde(z, u);
  assert.equal(M.eintrag(g.id).titel, 'Kosten für [[Kapstadt]]s Flüge'); assert.equal(M.rueckverweise(z.id).length, 1);
});
test('Suche versteht Fragen und Tippfehler', () => {
  const p = M.finde('Karin Voss') || M.neu('thema', 'Karin Voss');
  const a = M.neu('aufgabe', 'Angebot Müller prüfen', { bezug: [p.id], faellig: iso(), tags: ['büro'] });
  M.neu('aufgabe', 'Rasen mähen', { faellig: plus(iso(), 40) });
  const ids = q => suche(q).treffer.map(t => t.e.id);
  assert.deepEqual(ids('offene Aufgaben mit Karin Voss heute'), [a.id]);
  assert.equal(ids('mueller')[0], a.id); assert.equal(ids('Angbeot')[0], a.id); assert.deepEqual(ids('#büro'), [a.id]);
  assert.deepEqual(ids('gibtesnicht'), []);
  assert.ok(fastGleich('konzept', 'konzpet') && !fastGleich('konzept', 'kontext'));
});
test('Zusammenführen: nichts wird still überschrieben', () => {
  const b = { id: 'b', k: 'b', e: 'e', art: 'p', text: 'alt', ord: 1, mod: 1, dev: 'A' };
  let r = fuehreZusammen(b, { ...b, text: 'meins', mod: 2 }, { ...b, ord: 5, mod: 3, dev: 'B' });
  assert.equal(r.konflikte, 0); assert.equal(r.rec.text, 'meins'); assert.equal(r.rec.ord, 5);
  r = fuehreZusammen(b, { ...b, text: 'meins', mod: 2 }, { ...b, text: 'deins', mod: 3, dev: 'B' });
  assert.equal(r.konflikte, 1); assert.equal(r.rec.text, 'meins'); assert.deepEqual(r.rec.konflikte, [{ feld: 'text', wert: 'deins', dev: 'B', am: 3 }]);
  r = fuehreZusammen(b, { ...b, geloescht: 9, mod: 9 }, { ...b, text: 'deins', mod: 3, dev: 'B' });
  assert.ok(!r.rec.geloescht && r.rec.loeschVorschlag); assert.equal(r.rec.text, 'deins');
  r = fuehreZusammen(b, { ...b, text: 'meins', mod: 3 }, { ...b, geloescht: 9, mod: 9, dev: 'B' });
  assert.ok(!r.rec.geloescht && r.rec.loeschVorschlag.dev === 'B');
  r = fuehreZusammen(b, { ...b, geloescht: 9, mod: 9 }, { ...b, mod: 2, ord: 1 }); assert.equal(r.rec.geloescht, 9);
  r = fuehreZusammen({ ...b, tags: ['a', 'b'] }, { ...b, tags: ['a', 'c'], mod: 2 }, { ...b, tags: ['a', 'b', 'd'], mod: 3 }); assert.deepEqual(r.rec.tags, ['a', 'c', 'd']);
  r = fuehreZusammen(null, { id: 't', k: 'e', titel: '', erstellt: 5, mod: 5 }, { id: 't', k: 'e', titel: '', erstellt: 3, mod: 6 }); assert.equal(r.konflikte, 0); assert.equal(r.rec.erstellt, 3);
});
test('Export und Wiedereinlesen sind verlustfrei', async () => {
  const e = M.neu('recherche', 'Heikel: „Titel“ / mit * Zeichen', { quelle: 'https://a.b/?x=1', tags: ['a', 'ä-b'] });
  const a = M.neu('aufgabe', 'Heikle Aufgabe');
  S.aendere('x', () => {
    for (const [art, text, m] of [['p', '- kein Punkt\n# keine Überschrift\n\nmit Leerzeile'], ['p', ''], ['punkt', 'eins\nzwei', { ein: 2 }], ['kopf', 'Kopf'], ['zitat', 'a\n\n> b'], ['code', '```\nx %% y\n```'], ['p', '100%% sicher \\ ja\n\\zurück'], ['aufgabe', '', { ref: a.id }], ['datei', '', { datei: { name: 'a%%b.png', typ: 'image/png', groesse: 3 } }], ['p', '  eingerückt  ']])
      M.neuerBlock(e.id, { art, text, ...m });
  });
  const alle = M.eintraege(), zip = await entpacke(await packe(MD.alsDateien(alle, M.bloecke, id => S.recs.get(id))).arrayBuffer());
  assert.equal(zip.length, alle.length);
  for (const f of zip) { const p = MD.liesMd(f.name, alsText(f.daten), S.uid); assert.ok(MD.gleicherInhalt(p, M.eintrag(p.eintrag.id), M.bloecke(p.eintrag.id)), alsText(f.daten) + JSON.stringify(p.bloecke, null, 1)); }
});
test('Fremde Notizen einlesen', () => {
  let r = MD.liesMd('Vault/Reise.md', '---\ntags: [urlaub, "2027"]\naliases:\n  - Trip\n---\nMit [[Anna|ihr]] weg\nzweite Zeile\n\n- [ ] Flug buchen 📅 2027-01-02\n- [x] Hotel\n  - Unterpunkt\n\n> Zitat', S.uid);
  assert.deepEqual(r.eintrag.tags, ['urlaub', '2027']); assert.deepEqual(r.eintrag.alias, ['Trip']);
  assert.deepEqual(r.bloecke.map(b => b.art), ['p', 'aufgabe', 'aufgabe', 'punkt', 'zitat']); assert.equal(r.bloecke[1].neu.faellig, '2027-01-02'); assert.ok(r.bloecke[2].neu.fertig);
  r = MD.liesMd('Projekt X 0123456789abcdef0123456789abcdef.md', '# Projekt X\n\nSiehe [Plan](Plan%20B%200123456789abcdef0123456789abcdef.md)', S.uid);
  assert.equal(r.eintrag.titel, 'Projekt X'); assert.equal(r.bloecke[0].text, 'Siehe [[Plan B|Plan]]'.replace('Plan B|Plan', 'Plan B|Plan'));
  assert.equal(MD.liesMd('journals/2026_12_29.md', '- TODO anrufen', S.uid).eintrag.id, 'tag-2026-12-29');
});
test('Verschlüsselung: Code, Passphrase, Blatt', async () => {
  const code = await K.neuerCode(), not = await K.neuerCode(), c = await K.liesCode(code), h = K.neuerHauptschluessel();
  const hu = await K.huellen(h, c, 'vier zufällige wörter', await K.liesCode(not));
  assert.deepEqual(await K.mitPassphrase(hu, await K.liesCode(code.toLowerCase().replace(/-/g, ' ')), 'vier zufällige wörter'), h);
  assert.deepEqual(await K.mitBlatt(hu, await K.liesCode(not)), h);
  await assert.rejects(K.mitPassphrase(hu, c, 'falsch'), /passt nicht/);
  await assert.rejects(K.liesCode(code.slice(0, -1) + (code.at(-1) === 'A' ? 'B' : 'A')), /Tippfehler/);
  const b = await K.schluesselbund(h), kid = await K.kennung(b, 'tag-2026-12-29'), d = await K.verschluessele(b, 't', kid, { text: 'Geheim äöü' });
  assert.deepEqual(await K.entschluessele(b, 't', kid, d), { text: 'Geheim äöü' });
  await assert.rejects(K.entschluessele(b, 't', 'andere-kennung', d));
});

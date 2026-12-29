// Suche, die Fragen versteht: „offene Aufgaben mit Anna diese Woche“. Rechnet nur auf dem Gerät.
import { eintraege, bloecke, ziele, namenVon, tagsVon, recFalte, verbundenMit, titelVon, zuletzt, STATUS } from './modell.js';
import { iso, plus, plusMonate, montag, MONATE, ausIso } from './datum.js';
import { falte } from './text.js';

const FUELL = new Set('mit von vom fur bei zu zum zur im in am an auf und oder der die das den dem des ein eine einen alle alles was wer wo wann hat habe ich ist sind war uber aus meine mein mir zeig zeige alles gibt es noch wegen seit'.split(' '));
const TYP = [[/^aufgaben?$/, 'aufgabe', 'Aufgaben'], [/^projekte?$/, 'projekt', 'Projekte'], [/^(gedanken?|notiz(en)?)$/, 'gedanke', 'Gedanken'], [/^recherchen?$/, 'recherche', 'Recherchen'], [/^(personen?|themen|thema)$/, 'thema', 'Personen und Themen']];
const STAT = [[/^offenen?r?$/, 'offen'], [/^erledigten?r?s?$/, 'erledigt'], [/^(wartenden?|wartet|warten)$/, 'wartet'], [/^(uberfalligen?|uberfallig)$/, 'spaet']];

export function verstehe(frage, heute = iso()) {
  const filter = []; let q = ' ' + falte(frage.replace(/#([\p{L}\d_/-]+)/gu, (_, t) => { filter.push({ art: 'tag', wert: falte(t), name: `#${t}`, roh: `#${t}` }); return ' '; })) + ' ';
  const nimm = (re, f) => { const m = re.exec(q); if (!m) return; const x = f(m); if (x) { filter.push({ ...x, roh: m[0].trim() }); q = q.slice(0, m.index) + ' ' + q.slice(m.index + m[0].length); } };
  const mo = montag(heute), m1 = heute.slice(0, 8) + '01', zeit = (von, bis, name) => ({ art: 'zeit', von, bis, name });
  nimm(/ (?:von )?(vorgestern|gestern|heute|morgen|ubermorgen) /, m => { const n = { vorgestern: -2, gestern: -1, heute: 0, morgen: 1, ubermorgen: 2 }[m[1]], d = plus(heute, n); return zeit(d, d, m[1].replace('uber', 'über')); });
  nimm(/ (?:in |in der )?(diese|letzte|nachste)[rn]? woche /, m => { const n = { diese: 0, letzte: -7, nachste: 7 }[m[1]]; return zeit(plus(mo, n), plus(mo, n + 6), `${m[1].replace('nach', 'näch')} Woche`); });
  nimm(/ (?:im |in )?(diesen|letzten|nachsten|diesem|letztem|nachstem) monat /, m => { const n = /^d/.test(m[1]) ? 0 : /^l/.test(m[1]) ? -1 : 1, a = plusMonate(m1, n); return zeit(a, plus(plusMonate(a, 1), -1), `${['letzter', 'dieser', 'nächster'][n + 1]} Monat`); });
  const monF = MONATE.map(falte);
  nimm(new RegExp(` (?:im )?(${monF.join('|')})(?: (\\d{4}))? `), m => {
    const i = monF.indexOf(m[1]); let j = +m[2] || ausIso(heute).getFullYear(); if (!m[2] && i > ausIso(heute).getMonth()) j--;
    const a = `${j}-${String(i + 1).padStart(2, '0')}-01`; return zeit(a, plus(plusMonate(a, 1), -1), `${MONATE[i]} ${j}`);
  });
  nimm(/ ohne (projekt|falligkeit|datum|verbindung) /, m => ({ art: 'ohne', wert: m[1] === 'datum' ? 'falligkeit' : m[1], name: `ohne ${{ projekt: 'Projekt', verbindung: 'Verbindung' }[m[1]] || 'Fälligkeit'}` }));
  nimm(/ favoriten? /, () => ({ art: 'fav', name: 'Favoriten' }));
  for (const z of [...ziele()].sort((a, b) => b.titel.length - a.titel.length)) for (const n of namenVon(z)) {
    const f = falte(n); if (f.length < 3) continue;
    nimm(new RegExp(` (?:mit |von |zu |fur |uber )?(?:projekt |person |thema )?${f.replace(/[^a-z0-9 ]/g, '.')}s? `), () => ({ art: 'ziel', wert: z.id, auch: ziele().filter(x => namenVon(x).some(y => falte(y) === f)).map(x => x.id), namen: namenVon(z).map(falte), name: `verbunden mit ${titelVon(z)}` }));
  }
  const rest = [];
  for (const w of q.split(/[\s,?!]+/).filter(Boolean)) {
    const t = TYP.find(x => x[0].test(w)), s = STAT.find(x => x[0].test(w));
    if (t && !filter.some(f => f.art === 'typ')) filter.push({ art: 'typ', wert: t[1], name: t[2], roh: w });
    else if (s) filter.push({ art: 'status', wert: s[1], name: s[1] === 'spaet' ? 'überfällig' : STATUS[s[1]].toLowerCase(), roh: w });
    else if (!FUELL.has(w)) rest.push(w);
  }
  if (filter.some(f => f.art === 'status') && !filter.some(f => f.art === 'typ')) filter.push({ art: 'typ', wert: 'aufgabe', name: 'Aufgaben', roh: '' });
  return { filter, worte: rest };
}
const nennt = (e, namen) => [recFalte(e), ...bloecke(e.id).map(recFalte)].some(t => namen.some(n => ` ${t.replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${n.replace(/[^a-z0-9]+/g, ' ')}`)));
const passt = (e, f, heute) => {
  if (f.art === 'typ') return e.typ === f.wert;
  if (f.art === 'tag') return tagsVon(e).some(t => falte(t).startsWith(f.wert));
  if (f.art === 'fav') return !!e.fav;
  if (f.art === 'ziel') return f.auch.some(id => e.id === id || verbundenMit(e, id)) || nennt(e, f.namen);
  if (f.art === 'ohne') return f.wert === 'projekt' ? !e.projekt && e.typ !== 'projekt' : f.wert === 'falligkeit' ? e.typ === 'aufgabe' && !e.faellig : !e.projekt && !e.bezug?.length && !/\[\[/.test(e.titel + bloecke(e.id).map(b => b.text).join());
  if (f.art === 'status') return e.typ === 'aufgabe' && (f.wert === 'spaet' ? e.status !== 'erledigt' && e.faellig && e.faellig < heute : f.wert === 'offen' ? e.status !== 'erledigt' : e.status === f.wert);
  if (f.art === 'zeit') {
    const in_ = d => d && d >= f.von && d <= f.bis;
    if (e.typ === 'aufgabe') return in_(e.status === 'erledigt' && e.erledigtAm ? iso(new Date(e.erledigtAm)) : e.faellig);
    return in_(e.datum || iso(new Date(e.erstellt)));
  }
};
/** Höchstens ein Tippfehler (falscher, fehlender, zusätzlicher oder vertauschter Buchstabe). */
export function fastGleich(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
function trifft(wort, text) {
  const i = text.indexOf(wort);
  if (i === 0 || (i > 0 && /[^a-z0-9]/.test(text[i - 1]))) return 3;
  if (i > 0) return 2;
  if (wort.length >= 5 && text.split(/[^a-z0-9]+/).some(w => w[0] === wort[0] && (fastGleich(wort, w) || (w.length > wort.length && fastGleich(wort, w.slice(0, wort.length)))))) return 1;
  return 0;
}
export function suche(frage, heute = iso(), aus = new Set()) {
  const v = verstehe(frage, heute); v.filter = v.filter.filter(f => !aus.has(f.name));
  if (!v.filter.length && !v.worte.length) return { ...v, treffer: [] };
  const treffer = [];
  for (const e of eintraege()) {
    if (!v.filter.every(f => passt(e, f, heute))) continue;
    let p = 0, block = null, ok = true; const bl = v.worte.length ? bloecke(e.id) : [];
    const tg = v.worte.length ? falte(tagsVon(e).join(' ')) : '';
    for (const w of v.worte) {
      let best = trifft(w, recFalte(e)) * 4; best = Math.max(best, trifft(w, tg) * 3);
      for (const b of bl) { const s = trifft(w, recFalte(b)); if (s && !block) block = b; best = Math.max(best, s); }
      if (!best) { ok = false; break; } p += best;
    }
    if (!ok) continue;
    if (recFalte(e) === v.worte.join(' ')) p += 40;
    if (v.filter.some(f => f.art === 'ziel' && f.wert === e.id)) p += 50;
    if (e.typ === 'projekt' || e.typ === 'thema') p += 3; if (e.fav) p += 2;
    treffer.push({ e, p, block });
  }
  treffer.sort((a, b) => b.p - a.p || zuletzt(b.e) - zuletzt(a.e));
  return { ...v, treffer };
}

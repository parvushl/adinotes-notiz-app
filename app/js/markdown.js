// Offene Daten: Export als Markdown (in Obsidian und jedem Editor lesbar) und verlustfreies Wiedereinlesen.
import { falte, tagsIn, schlicht } from './text.js';
import { gleich } from './speicher.js';
import { iso, gueltig } from './datum.js';

const ORDNER = { gedanke: 'Notizen', aufgabe: 'Aufgaben', projekt: 'Projekte', recherche: 'Recherche', thema: 'Themen' };
const EFELDER = ['typ', 'titel', 'status', 'art', 'faellig', 'zeit', 'wdh', 'projekt', 'bezug', 'tags', 'quelle', 'ziel', 'fav', 'datum', 'tagesnotiz', 'erledigtAm', 'log', 'alias', 'ignor', 'vorlage', 'vAus', 'erstellt', 'konflikte', 'loeschVorschlag'];
const BEXTRA = ['ref', 'datei', 'konflikte', 'loeschVorschlag', 'hoehe'];
const sauber = s => s.replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 90) || 'Ohne Titel';

export function eintragName(e) { return sauber(schlicht(e.titel) || (e.tagesnotiz ? e.datum : 'Ohne Titel')); }
function blockMd(b, hole) {
  const extra = {}; for (const k of BEXTRA) if (b[k] != null) extra[k] = b[k];
  const ein = '  '.repeat(b.ein || 0), t = b.text || '', schutz = s => s.replace(/^(?=\\|[-#>`!]|\d+\. )/gm, '\\');
  const zeilen = (erst, rest) => t.split('\n').map((z, i) => (i ? rest : erst) + z).join('\n');
  let s;
  if (b.art === 'kopf') s = '## ' + t.replace(/\n/g, ' ');
  else if (b.art === 'zitat') s = zeilen('> ', '> ');
  else if (b.art === 'code') { const z = '`'.repeat(Math.max(3, ...[...t.matchAll(/`+/g)].map(m => m[0].length + 1))); s = `${z}\n${t}\n${z}`; }
  else if (b.art === 'punkt') s = zeilen(`${ein}- `, `${ein}  `);
  else if (b.art === 'aufgabe') { const a = hole(b.ref); s = `${ein}- [${a?.status === 'erledigt' ? 'x' : ' '}] ${a ? `[[${eintragName(a)}]]` : 'gelöschte Aufgabe'}${a?.faellig ? ` 📅 ${a.faellig}` : ''}`; }
  else if (b.art === 'einbett') { const q = hole(b.ref), e = q && hole(q.e); s = e ? `![[${eintragName(e)}#^${b.ref}]]` : '(eingebetteter Absatz fehlt)'; }
  else if (b.art === 'datei') s = `![[Anhänge/${dateiName(b)}]]`;
  else s = schutz(t);
  if (b.art !== 'p' || b.ein) extra.art = b.art; if (b.ein) extra.ein = b.ein;
  const x = Object.keys(extra).length ? ` %%${JSON.stringify(extra).replace(/%/g, '\\u0025')}%%` : '';
  return `${s}${b.art === 'code' ? '\n' : ''}${x} ^${b.id}`;
}
export const dateiName = b => `${b.id.slice(0, 6)} ${sauber(b.datei.name)}`;
export function eintragMd(e, bloecke, hole) {
  const kopf = ['adinotes: 1', `id: ${JSON.stringify(e.id)}`];
  for (const k of EFELDER) if (e[k] != null) kopf.push(`${k === 'alias' ? 'aliases' : k}: ${JSON.stringify(e[k])}`);
  if (e.projekt && hole(e.projekt)) kopf.push(`projektname: ${JSON.stringify(`[[${eintragName(hole(e.projekt))}]]`)}`);
  return `---\n${kopf.join('\n')}\n---\n# ${schlicht(e.titel) || (e.tagesnotiz ? `Tagesnotiz ${e.datum}` : 'Ohne Titel')}\n\n${bloecke.map(b => blockMd(b, hole)).join('\n\n')}\n`;
}
/** Schlichter Text zum Kopieren, ohne Kennungen. */
export const lesbar = (e, bloecke, hole) => `# ${schlicht(e.titel) || e.datum}\n\n` + bloecke.map(b => blockMd(b, hole).replace(/(?: ?%%.*%%)? \^[a-z0-9-]+$/, '').replace(/^\\/gm, '')).join('\n\n') + '\n';

export function alsDateien(eintraege, bloeckeVon, hole) {
  const belegt = new Set(), aus = [];
  for (const e of eintraege) {
    const ordner = e.vorlage ? 'Vorlagen' : e.tagesnotiz ? 'Tagesnotizen' : ORDNER[e.typ]; let n = eintragName(e), i = 2, p;
    while (belegt.has((p = `${ordner}/${n}.md`).toLowerCase())) n = `${eintragName(e)} (${i++})`;
    belegt.add(p.toLowerCase()); aus.push({ name: p, daten: eintragMd(e, bloeckeVon(e.id), hole) });
  }
  return aus;
}
// ---- Einlesen -------------------------------------------------------------------
function kopfLesen(text) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text); if (!m) return [{}, text];
  const k = {}; let letzter = null;
  for (const z of m[1].split('\n')) {
    const p = /^\s+-\s+(.*)$/.exec(z) || /^-\s+(.*)$/.exec(z);
    if (p && letzter) { (Array.isArray(k[letzter]) ? k[letzter] : (k[letzter] = [])).push(p[1].replace(/^["']|["']$/g, '')); continue; }
    const q = /^([\p{L}\w-]+):\s*(.*)$/u.exec(z); if (!q) continue;
    letzter = q[1]; let v = q[2].trim();
    try { v = JSON.parse(v); } catch { v = /^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean) : v.replace(/^["']|["']$/g, ''); }
    k[letzter] = v;
  }
  return [k, text.slice(m[0].length)];
}
const ID = / \^([a-z0-9-]{6,40})$/;
function eigenLesen(k, rumpf, zufall) {
  const e = { id: k.id, k: 'e' }; for (const f of EFELDER) { const w = k[f === 'alias' ? 'aliases' : f]; if (w != null && w !== '') e[f] = w; }
  e.titel ??= '';
  const bloecke = []; let puffer = [], ord = 1000;
  const fertig = id => {
    const roh = puffer.join('\n').replace(/^\n+|\n+$/g, ''); puffer = []; if (!id && !roh.trim()) return;
    let s = roh, x = {}; const mx = / ?%%(\{.*\})%%$/.exec(s); if (mx) { try { x = JSON.parse(mx[1]); s = s.slice(0, mx.index); } catch { /* von Hand verändert: als Text behalten */ } }
    if (!id && !x.art) { for (const b of fremdBloecke(s)) bloecke.push({ id: zufall(), k: 'b', e: e.id, ord: (ord += 1000), ...b }); return; }
    const art = x.art || 'p', einz = '  '.repeat(x.ein || 0);
    if (art === 'kopf') s = s.replace(/^#+ /, ''); else if (art === 'zitat') s = s.replace(/^> ?/gm, '');
    else if (art === 'punkt') s = s.split('\n').map((z, i) => z.slice(einz.length + 2)).join('\n');
    else if (art === 'code') s = s.replace(/^`+\n/, '').replace(/\n`+\n?$/, '');
    else if (['aufgabe', 'einbett', 'datei'].includes(art)) s = ''; else s = s.replace(/^\\/gm, '');
    bloecke.push({ ...x, id: id || zufall(), k: 'b', e: e.id, art, text: s, ord: (ord += 1000) });
  };
  for (const z of rumpf.replace(/^\n*# .*\n/, '').split('\n')) {
    const m = ID.exec(z); if (m) { puffer.push(z.slice(0, m.index)); fertig(m[1]); }
    // Leerzeile ohne Kennung zuvor: Text, der außerhalb der App ergänzt wurde, sammelt sich bis zur nächsten Kennung.
    else puffer.push(z);
  }
  fertig(null);
  return { eintrag: e, bloecke, eigen: true };
}
/** Fremdes Markdown (Obsidian, Notion, Logseq, einfache Textdateien) in Blöcke zerlegen. */
export function fremdBloecke(text) {
  const l = []; let absatz = [], code = null;
  const ab = () => { if (absatz.length) l.push({ art: 'p', text: absatz.join('\n') }); absatz = []; };
  for (const z of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (code) { if (/^\s*```/.test(z)) { l.push({ art: 'code', text: code.join('\n') }); code = null; } else code.push(z); continue; }
    if (/^\s*```/.test(z)) { ab(); code = []; continue; }
    if (!z.trim() || /^\s*(---|\*\*\*)\s*$/.test(z)) { ab(); continue; }
    let m;
    if ((m = /^#{1,6}\s+(.+)$/.exec(z))) { ab(); l.push({ art: 'kopf', text: m[1] }); }
    else if ((m = /^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/.exec(z))) {
      ab(); const ein = Math.min(4, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), s = m[2];
      const c = /^\[([ xX/-])\]\s+(.*)$/.exec(s) || (/^(TODO|DOING|LATER|NOW|DONE)\s+(.*)$/.exec(s));
      if (c) { const d = /(?:📅|⏳)\s*(\d{4}-\d{2}-\d{2})/u.exec(c[2]); l.push({ art: 'aufgabe', ...(ein ? { ein } : {}), neu: { titel: c[2].replace(/\s*(?:📅|⏳|✅|➕|🛫)\s*\d{4}-\d{2}-\d{2}/gu, '').trim(), fertig: /^(x|X|DONE)$/.test(c[1]), faellig: d?.[1] } }); }
      else l.push({ art: 'punkt', text: s, ...(ein ? { ein } : {}) });
    } else if ((m = /^>\s?(.*)$/.exec(z))) { ab(); const v = l.at(-1); v?.art === 'zitat' && v._o ? v.text += '\n' + m[1] : l.push({ art: 'zitat', text: m[1], _o: 1 }); continue; }
    else if (/^\s{2,}\S/.test(z) && l.at(-1)?.art === 'punkt' && !absatz.length) l.at(-1).text += '\n' + z.trim();
    else absatz.push(z);
    if (l.length && l.at(-1)._o) delete l.at(-1)._o;
  }
  ab(); if (code) l.push({ art: 'code', text: code.join('\n') });
  return l.map(({ _o, ...b }) => b);
}
const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/** Liest eine Markdown- oder Textdatei. Fremde Dateien erhalten eine aus dem Inhalt berechnete Kennung, damit doppeltes Einlesen nichts verdoppelt. */
export function liesMd(name, text, zufall) {
  const [k, rumpf] = kopfLesen(text);
  if (k.adinotes && k.id) return eigenLesen(k, rumpf, zufall);
  let datei = name.split('/').pop().replace(/\.(md|markdown|txt)$/i, '').replace(/\s+[0-9a-f]{32}$/i, ''), r = rumpf;
  const t = /^(\d{4})[-_](\d{2})[-_](\d{2})$/.exec(datei), datum = t && gueltig(t.slice(1).join('-')) ? t.slice(1).join('-') : null;
  const h1 = /^\s*#\s+(.+)\n?/.exec(r);
  let titel = typeof k.title === 'string' && k.title || typeof k.titel === 'string' && k.titel || datei;
  if (h1 && (falte(h1[1]) === falte(titel) || !k.title)) { titel = h1[1].trim(); r = r.slice(h1[0].length); }
  const lok = s => decodeURIComponent(s).split('/').pop().replace(/\.md$/i, '').replace(/\s+[0-9a-f]{32}$/i, '');
  r = r.replace(/(!?)\[([^\]\n]*)\]\(([^)\s]+\.md)\)/gi, (g, b, a, z) => { try { const l = lok(z); return `[[${l === a || !a ? l : `${l}|${a}`}]]`; } catch { return g; } })
    .replace(/\[\[([^\]|#\n]+)#[^\]|\n]*(\|[^\]\n]*)?\]\]/g, '[[$1$2]]').replace(/ \^[a-zA-Z0-9-]+$/gm, '');
  const tags = [].concat(k.tags || k.tag || []).flatMap(x => String(x).split(/[,\s]+/)).map(x => x.replace(/^#/, '')).filter(Boolean);
  const id = datum ? `tag-${datum}` : `ein-${hash(name + '\u0000' + text)}`, e = { id, k: 'e', typ: 'gedanke', titel: datum ? '' : titel, datum: datum || (gueltig(String(k.date || k.created || '').slice(0, 10)) ? String(k.date || k.created).slice(0, 10) : iso()), erstellt: Date.now() };
  if (datum) e.tagesnotiz = true; if (tags.length) e.tags = [...new Set(tags)];
  const al = [].concat(k.aliases || k.alias || []).filter(Boolean); if (al.length) e.alias = al.map(String);
  const q = k.source || k.url || k.quelle; if (typeof q === 'string' && q) { e.quelle = q; e.typ = 'recherche'; }
  return { eintrag: e, bloecke: mitKennung(fremdBloecke(r), id), eigen: false };
}
const mitKennung = (l, id) => l.map((b, i) => ({ ...b, id: `${id}-${i}`, k: 'b', e: id, text: b.text ?? '', ord: (i + 1) * 1000 }));
export function liesKeep(name, j) {
  if (j.isTrashed || (j.textContent == null && !j.listContent && !j.title)) return null;
  const id = `ein-${hash(name + JSON.stringify(j))}`, am = Math.floor((j.createdTimestampUsec || j.userEditedTimestampUsec || Date.now() * 1000) / 1000);
  const e = { id, k: 'e', typ: 'gedanke', titel: j.title || (j.textContent || 'Liste').split('\n')[0].slice(0, 80), erstellt: am, datum: iso(new Date(am)), fav: j.isPinned || undefined };
  if (j.labels?.length) e.tags = j.labels.map(l => l.name.replace(/\s+/g, '-'));
  const l = [...fremdBloecke(j.textContent || ''), ...(j.listContent || []).map(x => ({ art: 'aufgabe', neu: { titel: x.text, fertig: x.isChecked } }))];
  return { eintrag: e, bloecke: mitKennung(l, id), eigen: false };
}
export function liesEnex(text) {
  const d = new DOMParser().parseFromString(text, 'text/xml'); if (d.querySelector('parsererror')) throw new Error('Die Evernote-Datei ist beschädigt.');
  return [...d.querySelectorAll('note')].map(n => {
    const h = n.querySelector('content')?.textContent || '', titel = n.querySelector('title')?.textContent || 'Ohne Titel', id = `ein-${hash(titel + h)}`;
    const x = new DOMParser().parseFromString(h.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/g, '').replace(/<en-todo checked="true"\s*\/?>/g, '- [x] ').replace(/<en-todo[^>]*>/g, '- [ ] ').replace(/<li[^>]*>/g, '<li>- ').replace(/<(\/(div|p|li|h\d|ul|ol|tr)|br\s*\/?)>/g, '\n$&'), 'text/html');
    const c = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/.exec(n.querySelector('created')?.textContent || ''), am = c ? Date.UTC(c[1], c[2] - 1, c[3], c[4], c[5]) : Date.now();
    const e = { id, k: 'e', typ: 'gedanke', titel, erstellt: am, datum: iso(new Date(am)) };
    const tags = [...n.querySelectorAll('tag')].map(t => t.textContent.replace(/\s+/g, '-')); if (tags.length) e.tags = tags;
    const q = n.querySelector('source-url')?.textContent; if (q) { e.quelle = q; e.typ = 'recherche'; }
    return { eintrag: e, bloecke: mitKennung(fremdBloecke(x.body.textContent.replace(/\u00a0/g, ' ')), id), eigen: false };
  });
}
/** Vergleicht einen gelesenen Stand mit dem im Speicher. Reihenfolge zählt, die inneren Sortierzahlen nicht. */
export function gleicherInhalt(p, e, bl) {
  const n = (r, f) => f.map(k => r[k] === '' || r[k] === false ? null : r[k] ?? null);
  return !!e && gleich(n(p.eintrag, EFELDER), n(e, EFELDER)) && p.bloecke.length === bl.length
    && p.bloecke.every((b, i) => b.id === bl[i].id && b.art === bl[i].art && (b.ein || 0) === (bl[i].ein || 0)
      && (['aufgabe', 'einbett', 'datei'].includes(b.art) || (b.art === 'kopf' ? (bl[i].text || '').replace(/\n/g, ' ') : bl[i].text || '') === b.text) && gleich(n(b, BEXTRA), n(bl[i], BEXTRA)));
}
export { tagsIn };

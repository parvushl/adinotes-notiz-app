// Wissensnetz: zeigt nur, was ohnehin verbunden ist. Bewusst eine Nebenansicht.
import * as M from './modell.js';
import { h, adresse } from './ui.js';
export function netz() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), info = h('p', { class: 'ruhig' });
  const wurzel = h('div', { class: 'seite weit' }, h('div', { class: 'seitenkopf' }, h('h1', {}, 'Wissensnetz')), info, h('div', { class: 'netz' }, svg)); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Netz der Verbindungen');
  const S = (n, a) => { const e = document.createElementNS(svg.namespaceURI, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  requestAnimationFrame(() => {
    const kanten = new Map(), grad = new Map();
    for (const e of M.eintraege()) for (const { e: q } of M.rueckverweise(e.id)) { const k = [e.id, q.id].sort().join('|'); if (!kanten.has(k)) { kanten.set(k, [e.id, q.id]); for (const x of [e.id, q.id]) grad.set(x, (grad.get(x) || 0) + 1); } }
    const ids = [...grad].sort((a, b) => b[1] - a[1]).slice(0, 150).map(x => x[0]), drin = new Set(ids), kk = [...kanten.values()].filter(([a, b]) => drin.has(a) && drin.has(b));
    if (!ids.length) { info.textContent = 'Noch keine Verbindungen. Sie entstehen, sobald ein Eintrag einen anderen erwähnt.'; svg.parentNode.hidden = true; return; }
    info.textContent = `${ids.length} verbundene Einträge, ${kk.length} Verbindungen${grad.size > 150 ? ', gezeigt sind die 150 am besten vernetzten' : ''}. Antippen hebt die Nachbarn hervor, noch einmal öffnet die Seite.`;
    const B = svg.clientWidth || 800, H = svg.clientHeight || 560, n = ids.map((id, i) => ({ id, x: B / 2 + Math.cos(i * 2.4) * (30 + 14 * Math.sqrt(i)) * 1.4, y: H / 2 + Math.sin(i * 2.4) * (30 + 14 * Math.sqrt(i)), g: grad.get(id) })), im = new Map(n.map(x => [x.id, x]));
    const ab = Math.min(150, Math.sqrt(B * H / n.length) * .75);
    for (let r = 0; r < 300; r++) { const w = 1 - r / 300;
      for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const a = n[i], b = n[j]; let dx = a.x - b.x || .1, dy = (a.y - b.y || .1) * 1.6; const d = Math.hypot(dx, dy), f = Math.min(12, ab * ab / d / d * 1.6) * w; dx *= f / d; dy *= f / d; a.x += dx; a.y += dy; b.x -= dx; b.y -= dy; }
      for (const [p, q] of kk) { const a = im.get(p), b = im.get(q), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - ab) / d * .08 * w; a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f; }
      for (const a of n) { a.x += (B / 2 - a.x) * .012 * w; a.y += (H / 2 - a.y) * .02 * w; }
    }
    const xs = n.map(a => a.x), ys = n.map(a => a.y), x0 = Math.min(...xs) - 70, y0 = Math.min(...ys) - 30, bx = Math.max(...xs) - x0 + 70, by = Math.max(...ys) - y0 + 40; svg.setAttribute('viewBox', `${x0} ${y0} ${Math.max(bx, B * .7)} ${Math.max(by, H * .7)}`);
    const l = kk.map(([a, b]) => { const p = im.get(a), q = im.get(b), e = S('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y }); svg.append(e); return [a, b, e]; }); let an = null;
    for (const p of n) {
      const e = M.eintrag(p.id), t = e.tagesnotiz ? e.datum.split('-').reverse().slice(0, 2).join('.') + '.' : M.titelVon(e), g = S('g', { class: e.typ, tabindex: 0, role: 'link', 'aria-label': t }), r = 4 + Math.min(9, Math.sqrt(p.g) * 2.4);
      g.append(S('circle', { cx: p.x, cy: p.y, r: Math.max(r, 14), fill: 'transparent' }), S('circle', { cx: p.x, cy: p.y, r }));
      if (['projekt', 'thema'].includes(e.typ) || n.length < 30) { const x = S('text', { x: p.x, y: p.y + r + 13, 'text-anchor': 'middle' }); x.textContent = t.length > 26 && !['projekt', 'thema'].includes(e.typ) ? t.slice(0, 25) + '…' : t; g.append(x); } const ti = S('title', {}); ti.textContent = t; g.append(ti);
      const f = () => { if (an === p.id) { location.hash = adresse(e); return; } an = p.id; const nb = M.nachbarn(p.id); svg.classList.add('wahl'); svg.querySelectorAll('g').forEach(x => x.classList.toggle('nah', x === g || nb.has(x.dataset.id))); l.forEach(([a, b, x]) => x.classList.toggle('nah', a === p.id || b === p.id)); };
      g.dataset.id = p.id; g.addEventListener('click', f); g.addEventListener('keydown', x => x.key === 'Enter' && f()); svg.append(g);
    }
  });
  return wurzel;
}

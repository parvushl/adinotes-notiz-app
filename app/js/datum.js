export const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const zz = n => String(n).padStart(2, '0');

/** Datum als JJJJ-MM-TT in Ortszeit (nie toISOString, das wäre Weltzeit). */
export const iso = (d = new Date()) => `${d.getFullYear()}-${zz(d.getMonth() + 1)}-${zz(d.getDate())}`;
export const ausIso = s => { const [j, m, t] = s.split('-').map(Number); return new Date(j, m - 1, t, 12); };
export const plus = (s, n) => { const d = ausIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const plusMonate = (s, n) => {
  const d = ausIso(s), tag = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(tag, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
};
export const abstand = (a, b) => Math.round((ausIso(b) - ausIso(a)) / 864e5);
export const montag = s => plus(s, -((ausIso(s).getDay() + 6) % 7));
export const gueltig = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(ausIso(s)) === s;
export const uhrzeit = t => { const d = new Date(t); return `${zz(d.getHours())}:${zz(d.getMinutes())}`; };

export function lang(s) {
  const d = ausIso(s), j = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${TAGE[d.getDay()]}, ${d.getDate()}. ${MONATE[d.getMonth()]}${j}`;
}
export function kurz(s, heute = iso()) {
  const n = abstand(heute, s);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === 2) return 'übermorgen';
  if (n === -1) return 'gestern';
  const d = ausIso(s);
  if (n > 2 && n < 7) return TAGE[d.getDay()];
  const j = d.getFullYear() !== ausIso(heute).getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${d.getDate()}. ${MONATE[d.getMonth()]}${j}`;
}
export function vorZeit(t) {
  const m = Math.floor((Date.now() - t) / 6e4);
  if (m < 1) return 'gerade eben';
  if (iso(new Date(t)) === iso()) return `heute um ${uhrzeit(t)}`;
  return `${kurz(iso(new Date(t)))} um ${uhrzeit(t)}`;
}
export function naechste(s, w, heute = iso()) {
  const schritt = x => w.einheit === 'tag' ? plus(x, w.n) : w.einheit === 'woche' ? plus(x, 7 * w.n) : null;
  if (schritt(s)) { do s = schritt(s); while (s <= heute); return s; }
  const mon = (w.einheit === 'jahr' ? 12 : 1) * w.n; // immer vom Anfang rechnen: 31. bleibt Monatsletzter
  let i = 1; while (plusMonate(s, mon * i) <= heute) i++;
  return plusMonate(s, mon * i);
}
export const wdhText = w => !w ? '' : w.n === 1
  ? { tag: 'jeden Tag', woche: 'jede Woche', monat: 'jeden Monat', jahr: 'jedes Jahr' }[w.einheit]
  : `alle ${w.n} ${{ tag: 'Tage', woche: 'Wochen', monat: 'Monate', jahr: 'Jahre' }[w.einheit]}`;

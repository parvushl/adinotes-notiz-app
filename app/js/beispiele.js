// Gekennzeichnete Beispieldaten zum Ausprobieren. Alles frei erfunden.
import { aendere, setzeFelder, recs } from './speicher.js';
import * as M from './modell.js';
import { iso, plus, ausIso } from './datum.js';
const T = ['beispiel'];
export const hatBeispiele = () => [...M.eintraege(), ...M.vorlagen()].some(e => e.tags?.includes('beispiel')) || [...recs.values()].some(b => b.bsp && !b.geloescht);
export function entferneBeispiele() { aendere('Beispieldaten entfernt', () => { for (const r of [...recs.values()]) if ((r.bsp || (r.k === 'e' && r.tags?.includes('beispiel'))) && !r.geloescht) setzeFelder(r.id, { geloescht: Date.now() }); }); }
export function ladeBeispiele() {
  const h = iso(), am = n => ausIso(plus(h, n)).getTime();
  aendere('Beispieldaten', () => {
    const e = (typ, titel, f = {}, bl = [], n = 0) => { const x = M.neu(typ, titel, { tags: [...T, ...(f.t || [])], erstellt: am(n), datum: plus(h, n), ...f, t: undefined }); bl.forEach(b => M.neuerBlock(x.id, typeof b === 'string' ? { text: b } : b)); return x; };
    const garten = e('projekt', 'Gartenhaus', { ziel: 'Steht vor dem ersten Mai, mit Strom und trockenem Boden.', faellig: plus(h, 6), fav: true }, [{ art: 'kopf', text: 'Was noch unklar ist' }, { art: 'punkt', text: 'Braucht es ab 24 Quadratmetern eine Genehmigung?' }], -20);
    const reise = e('projekt', 'Reise nach Kapstadt', { ziel: 'Zwölf Tage, zwei Unterkünfte, ein Mietwagen.' }, ['Flüge erst buchen, wenn der Urlaub bestätigt ist.'], -14);
    const lena = e('thema', 'Lena Hartwig', { art: 'Person' }, ['Architektin, kennt die Bauordnung.'], -20);
    e('thema', 'Tomas Riedl', { art: 'Person' }, [], -12); e('thema', 'Holzschutz', { art: 'Thema' }, [], -9);
    e('aufgabe', 'Angebot für die Bodenplatte prüfen', { faellig: h, projekt: garten.id, zeit: '16:00' }, [], -3);
    e('aufgabe', 'Lena wegen der Genehmigung anrufen', { faellig: plus(h, -1), projekt: garten.id, bezug: [lena.id] }, [], -4);
    e('aufgabe', 'Reisepass verlängern', { faellig: plus(h, 3), projekt: reise.id, status: 'arbeit' }, [], -5);
    e('aufgabe', 'Antwort vom Holzhändler', { status: 'wartet', projekt: garten.id }, [], -6);
    e('aufgabe', 'Blumen gießen', { faellig: plus(h, 2), wdh: { einheit: 'woche', n: 1 } }, [], -8);
    e('aufgabe', 'Skizze mit Maßen zeichnen', { status: 'erledigt', erledigtAm: am(-2), projekt: garten.id }, [], -10);
    e('recherche', 'Lärche oder Douglasie für die Fassade', { quelle: 'Gespräch im Holzhandel', t: ['holz'] }, ['Lärche ist dauerhafter, Douglasie günstiger und leichter zu verarbeiten.', { art: 'zitat', text: 'Unbehandelt vergrauen beide. Das ist Farbe, kein Schaden.' }, 'Für das [[Gartenhaus]] reicht Douglasie, wenn der Dachüberstand groß genug ist. Mehr unter [[Holzschutz]].'], -9);
    e('gedanke', 'Fassade lieber senkrecht verschalen', { t: ['holz'] }, ['Wasser läuft bei senkrechter Schalung besser ab, sagt der Holzhandel. Passt auch besser zur Douglasie und zum Dachüberstand.'], -1);
    e('gedanke', 'Tomas Riedl war schon zweimal in Kapstadt', {}, ['Er schwört auf eine Unterkunft in Sea Point statt in der Innenstadt.'], -4);
    const g = M.tagesId(plus(h, -1)); if (!M.eintrag(g)) M.tagesnotiz(plus(h, -1));
    M.neuerBlock(g, { bsp: true, text: 'Mit [[Lena Hartwig]] über das [[Gartenhaus]] gesprochen: Der Abstand zum Zaun ist das eigentliche Problem, nicht die Größe.' });
    M.neuerBlock(M.tagesnotiz(h).id, { bsp: true, text: 'Beispiel: Tippe diesen Absatz an und schreibe zum Beispiel „Maße an Lena Hartwig schicken morgen“.' });
  });
}

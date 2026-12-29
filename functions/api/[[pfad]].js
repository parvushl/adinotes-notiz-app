// Briefkasten für verschlüsselte Pakete (Cloudflare Pages Function + D1). Kennt weder Schlüssel noch Inhalte.
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fehler = (status, text) => json({ fehler: text }, status);
const ID = /^[A-Za-z0-9_-]{24}$/;
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
const zahl = (x, s) => Number.isFinite(+x) && +x > 0 ? +x : s;

export async function onRequest({ request, env, params }) {
  const teile = params.pfad || [], art = request.method;
  // Für eine Person gedacht: ein Tresor. Der kostenlose Tarif erlaubt höchstens 500 MB je Datenbank, 400 MB lassen Luft.
  const MAX = zahl(env.MAX_TRESORE, 1), PLATZ = zahl(env.MB_JE_TRESOR, 400) * 1e6, db = env.DB;
  if (!db) return fehler(503, 'Der Abgleich ist noch nicht eingerichtet.');
  try {
    let koerper = null;
    if (art === 'POST' || art === 'PUT') {
      if (+request.headers.get('content-length') > 1_500_000) return fehler(413, 'Das Paket ist zu groß.');
      const t = await request.text(); if (t.length > 1_500_000) return fehler(413, 'Das Paket ist zu groß.');
      try { koerper = JSON.parse(t); } catch { return fehler(400, 'Unlesbare Anfrage.'); }
    }
    const huelleOk = h => h && ['a', 'b'].every(k => typeof h[k] === 'string' && h[k].length < 200);

    if (teile[0] === 'tresor' && teile.length === 1 && art === 'POST') {
      const { id, zugang, huelle } = koerper;
      if (!ID.test(id || '') || typeof zugang !== 'string' || zugang.length < 40 || !huelleOk(huelle)) return fehler(400, 'Unvollständige Angaben.');
      const r = await db.prepare('INSERT INTO tresore (id, zugang, huelle, seq, bytes) SELECT ?1, ?2, ?3, 0, 0 WHERE (SELECT COUNT(*) FROM tresore) < ?4 ON CONFLICT DO NOTHING RETURNING id')
        .bind(id, await hash(zugang), JSON.stringify({ a: huelle.a, b: huelle.b }), MAX).first();
      return r ? json({ ok: true }, 201) : fehler(507, 'Auf diesem Server ist schon ein Abgleich eingerichtet. Verbinde dieses Gerät mit dem vorhandenen Code.');
    }
    const id = teile[1];
    if (!['tresor', 'abgleich'].includes(teile[0]) || !ID.test(id || '')) return fehler(404, 'Unbekannte Adresse.');
    const t = await db.prepare('SELECT zugang, huelle, seq, bytes FROM tresore WHERE id = ?').bind(id).first();
    if (!t) return fehler(404, 'Unbekannter Tresor.');
    // Die Hülle ist nur mit Passphrase und Code (oder Blatt) zu öffnen; ihre Adresse ist selbst schon ein Geheimnis.
    if (teile[0] === 'tresor' && teile.length === 2 && art === 'GET') return json({ huelle: JSON.parse(t.huelle) });
    const z = request.headers.get('authorization')?.replace(/^Bearer /, '') || '';
    if (await hash(z) !== t.zugang) return fehler(401, 'Kein Zugang.');

    if (teile[0] === 'tresor') {
      if (teile[2] === 'belegung' && art === 'GET') return json({ bytes: t.bytes, platz: PLATZ });
      if (art === 'PUT' && huelleOk(koerper.huelle)) { await db.prepare('UPDATE tresore SET huelle = ? WHERE id = ?').bind(JSON.stringify({ a: koerper.huelle.a, b: koerper.huelle.b }), id).run(); return json({ ok: true }); }
      if (art === 'DELETE') { await db.batch([db.prepare('DELETE FROM pakete WHERE tresor = ?').bind(id), db.prepare('DELETE FROM tresore WHERE id = ?').bind(id)]); return json({ ok: true }); }
      return fehler(405, 'Nicht vorgesehen.');
    }
    if (art !== 'POST') return fehler(405, 'Nicht vorgesehen.');
    const seit = Math.max(0, Math.floor(+koerper.seit || 0)), l = koerper.aenderungen;
    if (!Array.isArray(l) || l.length > 200 || new Set(l.map(x => x?.id)).size !== l.length
      || !l.every(x => x && ID.test(x.id) && typeof x.daten === 'string' && x.daten.length <= 300_000 && /^[A-Za-z0-9+/=.]+$/.test(x.daten) && Number.isInteger(x.basis))) return fehler(400, 'Unlesbare Änderungen.');
    let angenommen = [], stand = t.seq;
    if (l.length) {
      const p = JSON.stringify(l), alt = await db.prepare("SELECT COALESCE(SUM(LENGTH(p.daten)), 0) AS n FROM json_each(?1) j JOIN pakete p ON p.tresor = ?2 AND p.id = j.value ->> 'id'").bind(p, id).first();
      const mehr = l.reduce((s, x) => s + x.daten.length, 0) - alt.n;
      if (mehr > 0 && t.bytes + mehr > PLATZ) return fehler(507, `Dein Speicherplatz auf dem Server (${PLATZ / 1e6} MB) ist voll. Auf diesem Gerät bleibt alles erhalten.`);
      // Beides läuft als eine Transaktion. Geschrieben wird nur, wenn der Absender den aktuellen Stand kannte (basis = seq).
      const [, r] = await db.batch([
        db.prepare('UPDATE tresore SET seq = seq + ?1, bytes = MAX(0, bytes + ?2) WHERE id = ?3').bind(l.length, mehr, id),
        db.prepare(`INSERT INTO pakete (tresor, id, seq, basis, daten)
          SELECT ?1, value ->> 'id', (SELECT seq FROM tresore WHERE id = ?1) - ?2 + key + 1, value ->> 'basis', value ->> 'daten' FROM json_each(?3) WHERE true
          ON CONFLICT (tresor, id) DO UPDATE SET seq = excluded.seq, basis = excluded.basis, daten = excluded.daten WHERE pakete.seq = excluded.basis
          RETURNING id, seq`).bind(id, l.length, p),
      ]);
      angenommen = r.results;
      if (angenommen.length < l.length) await db.prepare('UPDATE tresore SET bytes = (SELECT COALESCE(SUM(LENGTH(daten)), 0) FROM pakete WHERE tresor = ?1) WHERE id = ?1').bind(id).run();
    }
    const eigene = new Set(angenommen.map(x => `${x.id}|${x.seq}`)), GRENZE = 300;
    const { results } = await db.prepare('SELECT id, seq, LENGTH(daten) AS n FROM pakete WHERE tresor = ? AND seq > ? ORDER BY seq LIMIT ?').bind(id, seit, GRENZE + 1).all();
    stand = Math.max(t.seq, results.at(-1)?.seq || 0, ...angenommen.map(x => x.seq));
    let bis = seit, summe = 0, i = 0; const hol = [];
    for (; i < results.length && i < GRENZE; i++) {
      const x = results[i], e = eigene.has(`${x.id}|${x.seq}`);
      if (!e && summe + x.n > 2_000_000 && hol.length) break;
      if (!e) { hol.push(x.id); summe += x.n; } bis = x.seq;
    }
    const neu = hol.length ? (await db.prepare('SELECT id, seq, daten FROM pakete WHERE tresor = ?1 AND id IN (SELECT value FROM json_each(?2)) ORDER BY seq').bind(id, JSON.stringify(hol)).all()).results : [];
    return json({ angenommen, neu, bis, stand, mehr: i < results.length });
  } catch (e) {
    const m = String(e?.message || e);
    if (/limit|exceeded|quota|too many/i.test(m)) return fehler(429, 'Die kostenlose Tagesgrenze ist erreicht.');
    console.error(m); return fehler(500, 'Der Abgleich ist gerade gestört.');
  }
}
